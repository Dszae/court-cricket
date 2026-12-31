"""Turn photo-scanned surfaces into the small pictures the game uses.

    python tools/pack_scans.py <folder with the Poly Haven 1k JPGs>      (needs numpy, pillow)

Each surface becomes two pictures. <name>.jpg says how each spot differs from the surface's average colour (grey is no change),
so a wall keeps its own paint. <name>-relief.jpg has the slopes in red and green and the roughness in blue.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

SRC, OUT = Path(sys.argv[1]), Path(__file__).resolve().parents[1] / 'assets/court'
# name: scan, size, how much of the large blotches to keep (they give away the repeat), how much colour to keep
SCANS = {'concrete': ('concrete_floor_02', 1024, .35, .6), 'brick': ('red_bricks_04', 1024, .6, 1), 'plaster': ('white_plaster_02', 512, .6, .7),
         'stone': ('stone_wall', 1024, .8, 1), 'grass': ('leafy_grass', 1024, .4, .8), 'mat': ('hessian_230', 512, .5, .6)}


def blur(a, sigma):
    """A soft blur that wraps round, so the picture still repeats without a seam."""
    n = a.shape[0]; f = np.fft.fftfreq(n); g = np.exp(-2 * (np.pi * sigma) ** 2 * (f[:, None] ** 2 + f[None] ** 2))
    return np.stack([np.fft.ifft2(np.fft.fft2(a[..., i]) * g).real for i in range(a.shape[2])], -1)


for name, (scan, size, blotch, tint) in SCANS.items():
    read = lambda kind: np.asarray(Image.open(SRC / f'{scan}_{kind}_1k.jpg').convert('RGB').resize((size, size), Image.LANCZOS)) / 255.
    c = read('diff') ** 2.2; ratio = c / c.mean((0, 1)); low = blur(ratio, size / 14); ratio = np.maximum(ratio, .02) / np.maximum(low, .05) * low ** blotch; ratio /= ratio.mean((0, 1))
    grey = ratio.mean(2, keepdims=True); ratio = grey + (ratio - grey) * tint
    # Stored as a square root round .5, so dark cracks and pale mortar both have room: ratio = (picture * 2) ^ 2
    colour = np.clip(np.sqrt(np.maximum(ratio, 0)) * .5, 0, 1); n, r = read('nor_gl'), read('rough')[..., 1]
    relief = np.stack([n[..., 0], 1 - n[..., 1], r], -1)       # green points down the picture, the way the game reads it
    for a, end, q in ((colour, '', 84), (relief, '-relief', 82)): Image.fromarray((a * 255 + .5).astype('u1')).save(OUT / f'{name}{end}.jpg', quality=q, subsampling=0, optimize=True)
    print(name, size, [(OUT / f'{name}{e}.jpg').stat().st_size // 1024 for e in ('', '-relief')], 'KB', 'clipped', round(float((ratio > 4).mean()), 4), 'rough', round(float(r.mean()), 2))
