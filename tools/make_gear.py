"""Draws the leather, willow and sticker pictures in assets/gear.   python tools/make_gear.py   (numpy, pillow, scipy)

ball.jpg wraps round the ball with the seam along the middle row; ball-relief.jpg holds slopes in red and green and roughness in blue.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, zoom

ROOT = Path(__file__).resolve().parents[1]; OUT = ROOT / 'assets/gear'; OUT.mkdir(parents=True, exist_ok=True); rng = np.random.default_rng(7)
font = lambda s: ImageFont.truetype(str(next((ROOT / 'node_modules/@expo-google-fonts/barlow-condensed').rglob('*700Bold.ttf'))), s)
save = lambda a, name, q=92: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(OUT / name, quality=q, subsampling=0)
wrap = lambda a, s: gaussian_filter(a, s, mode=('nearest', 'wrap'))
unit = lambda a: (a - a.mean()) / a.std()


def ball(W=1024, H=512, R=36.):
    """All lengths in millimetres on the ball."""
    lon, lat = np.meshgrid((np.arange(W) + .5) / W * 2 * np.pi, (.5 - (np.arange(H) + .5) / H) * np.pi); up = lat * R; wide = np.cos(lat)
    # Noise laid on the round ball, so the poles don't pinch: sampled from a block by direction.
    d = np.stack([wide * np.cos(lon), np.sin(lat), wide * np.sin(lon)], -1)
    def cloud(n):
        g = rng.normal(0, 1, (n + 2,) * 3); p = (d * .5 + .5) * (n - 1); i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); out = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): out = out + g[i[..., 0] + a, i[..., 1] + b, i[..., 2] + c] * np.where(a, f[..., 0], 1 - f[..., 0]) * np.where(b, f[..., 1], 1 - f[..., 1]) * np.where(c, f[..., 2], 1 - f[..., 2])
        return unit(out)
    big, mid, pore, fine = cloud(5), cloud(14), cloud(70), cloud(120)
    high = .035 * pore + .02 * fine + .03 * mid                                 # the skin of the leather
    dull = np.clip(.5 + .5 * np.sign(lat) + .15 * mid, 0, 1)                    # one side is kept polished, the other is left to roughen
    scuff = np.clip(cloud(22) * .8 + big * .5 - 1.6 + .5 * dull, 0, 1); high -= .10 * scuff * (1 + .6 * fine)
    leather = np.array([.40, .022, .03]) * (1 + .13 * big + .07 * mid + .05 * pore)[..., None]; leather = leather * (1 - .55 * scuff[..., None]) + np.array([.45, .27, .22]) * .55 * scuff[..., None]
    # Each half is two pieces of leather, joined by a hidden stitch; the two joins stand at right angles.
    for sign, turn in ((1, 0), (-1, np.pi / 2)):
        off = np.abs(np.sin(lon - turn)) * wide * R; line = np.exp(-(off / .38) ** 2) * (lat * sign > .2); high -= .16 * line; leather *= (1 - .5 * line)[..., None]
    # The seam: two raised lips with a groove between them, and six rows of thread.
    high += .5 * np.clip(1.25 - abs(up) / 8.2, 0, 1) ** .5 * (abs(up) < 10); high -= .75 * np.exp(-(up / .45) ** 2); leather *= (1 - .55 * np.exp(-(up / .6) ** 2))[..., None]
    thread = np.zeros((H, W)); N = 78
    for k, row in enumerate((-7.0, -4.6, -2.2, 2.2, 4.6, 7.0)):
        lean = .32 * (1 if row > 0 else -1); u = ((lon * N / (2 * np.pi) + k * .5) % 1 - .5) * 2 * np.pi * R / N; v = up - row; a, b = u * np.cos(lean) + v * np.sin(lean), -u * np.sin(lean) + v * np.cos(lean)
        s = np.clip(1.25 - np.maximum(abs(a) / 1.02, 0) ** 4 - (b / .48) ** 2, 0, 1); thread = np.maximum(thread, s); high -= .10 * np.exp(-(v / .7) ** 2)
    high += .55 * np.sqrt(thread); cover = np.clip(thread * 3, 0, 1)[..., None]; leather = leather * (1 - cover) + np.array([.70, .62, .47]) * (.8 + .2 * np.sqrt(thread))[..., None] * (1 + .06 * fine)[..., None] * cover
    # Gold stamp, pressed into the polished side.
    at = Image.new('L', (900, 330), 0); pen = ImageDraw.Draw(at)
    for y, size, text in ((60, 84, 'COURT CRICKET'), (165, 120, 'THAPATHALI'), (270, 66, 'HAND STITCHED  156 g')): pen.text((450, y), text, fill=255, font=font(size), anchor='mm')
    ink = np.asarray(at) / 255.; x = (np.angle(np.exp(1j * (lon - np.pi * .75)))) * np.cos(np.radians(-36)) * R; y = -(np.degrees(lat) + 36) / 180 * np.pi * R; px, py = (x / 32 + .5) * 900, (y / 11.7 + .5) * 330; ok = (px > 0) & (px < 899) & (py > 0) & (py < 329); gold = np.zeros((H, W)); gold[ok] = ink[py[ok].astype(int), px[ok].astype(int)]
    gold = gaussian_filter(gold, .5) * np.clip(1.1 - .35 * np.clip(mid, 0, 2), 0, 1); high -= .06 * gold; leather = leather * (1 - .85 * gold[..., None]) + np.array([.62, .43, .13]) * .85 * gold[..., None]
    step = 2 * np.pi * R / W; gx, gy = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) / (2 * step * np.maximum(wide, .12)), np.gradient(high, axis=0) / step; l = np.sqrt(gx * gx + gy * gy + 1)
    rough = .34 + .22 * dull + .22 * scuff + .02 * pore; rough = rough * (1 - cover[..., 0]) + .85 * cover[..., 0]; rough = np.where(gold > .5, .36, rough)
    save(np.clip(leather, 0, 1) ** (1 / 2.2), 'ball.jpg'); save(np.stack([.5 - gx / l * .5, .5 + gy / l * .5, rough], -1), 'ball-relief.jpg')


def willow(W=256, H=1024):
    """The face of the blade: x across 11 cm, y down from the shoulder. Only light and dark round 1; the game adds each bat's colour."""
    x, y = np.meshgrid(np.linspace(-1, 1, W), np.linspace(0, 1, H)); soft = lambda s: unit(gaussian_filter(rng.normal(0, 1, (H, W)), s)); wave = .05 * soft((220, 60)) + .02 * soft((60, 30))
    line = (x + wave) * 4.6; saw = line - np.floor(line); grain = np.clip(saw ** 5, 0, 1); tone = .93 - .20 * grain + .022 * soft((60, 1.1)) + .016 * soft((14, .8)) + .03 * soft((160, 26))
    c = np.stack([tone, tone * (1 - .05 * grain), tone * (1 - .12 * grain)], -1)
    for kx, ky, r in ((.42, .71, .05), (-.55, .33, .032)): d = np.hypot((x - kx), (y - ky) * 4.8); c *= (1 - .32 * np.exp(-(d / r) ** 2) - .10 * np.exp(-((d - r * 1.8) / (r * .5)) ** 2))[..., None]
    v = np.abs(np.abs(x) - (.34 * (1 - y / .19))) * (y < .19); c *= (1 - .45 * np.exp(-(v / .022) ** 2) * (y < .19))[..., None]; inside = (np.abs(x) < .34 * (1 - y / .19)) & (y < .19); c[inside] *= [.86, .76, .60]       # the cane splice
    for _ in range(26):          # where balls have hit: a smear of red, thickest at the middle
        cx, cy, r = rng.normal(0, .34), rng.normal(.66, .10), rng.uniform(.10, .2); d = np.hypot((x - cx), (y - cy) * 5.2) / r; m = np.clip(1 - d * d, 0, 1) * np.clip(.5 + .5 * soft((3, 3)), 0, 1) * rng.uniform(.05, .22); c *= 1 - m[..., None] * np.array([.12, .75, .7])
    save(c, 'willow.jpg')


def sticker(W=256, H=640):
    """White letters and stripes on black: which part of the label takes the second colour."""
    im = Image.new('L', (W * 2, H * 2), 0); pen = ImageDraw.Draw(im); t = Image.new('L', (H * 2, W * 2), 0); q = ImageDraw.Draw(t); q.text((H * .98, W * .93), 'COURT', fill=255, font=font(400), anchor='mm'); q.text((H, W * 1.72), 'T H A P A T H A L I', fill=255, font=font(74), anchor='mm'); im.paste(t.rotate(-90, expand=True)); pen = ImageDraw.Draw(im)
    for k in range(3): pen.polygon([(0, 34 + k * 42), (W * 2, 4 + k * 42), (W * 2, 24 + k * 42), (0, 54 + k * 42)], fill=255); pen.polygon([(0, H * 2 - 24 - k * 42), (W * 2, H * 2 - 54 - k * 42), (W * 2, H * 2 - 34 - k * 42), (0, H * 2 - 4 - k * 42)], fill=255)
    im.resize((W, H), Image.LANCZOS).convert('RGB').save(OUT / 'sticker.jpg', quality=92)


ball(); willow(); sticker(); print({p.name: p.stat().st_size >> 10 for p in OUT.glob('*.jpg')})
