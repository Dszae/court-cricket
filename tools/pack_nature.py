"""Makes the sky and leaf pictures from Poly Haven's scans (CC0).   python tools/pack_nature.py <sky .hdr, equirectangular> <folder with the island_tree_02 glTF>      (needs numpy, pillow, opencv)

assets/court/heaven.jpg: the upper half of the sky, turned so the sun is in the middle. It holds the square root of the light over 2, so bright cloud keeps its shape. The sun's own glare is taken out, because the game adds a sun of its own.
assets/court/leaf.png: four twigs cut out of the scanned tree, two by two. Colour is a share of the crown's own colour.
"""
import json, sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / 'assets/court'


def sky(path):
    a = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)[..., ::-1].astype('f4'); h, w = a.shape[:2]; light = a @ np.array([.2126, .7152, .0722], 'f4'); y, x = np.unravel_index(light.argmax(), light.shape); a = np.roll(a, w // 2 - x, 1)[:h // 2]
    v, u = np.mgrid[:h // 2, :w]; lat, lon, high = (.5 - v / h) * np.pi, (u / w - .5) * 2 * np.pi, (.5 - y / h) * np.pi; away = np.degrees(np.arccos(np.clip(np.sin(lat) * np.sin(high) + np.cos(lat) * np.cos(high) * np.cos(lon), -1, 1))); glare = np.clip((11 - away) / 8, 0, 1)[..., None]; ring = np.median(a[(away > 11) & (away < 15)], 0)
    a = np.minimum(a, 3.2) * (1 - glare) + np.minimum(a, ring * 1.9) * glare; a[-6:] = a[-7]; a = cv2.resize(a, (4096, 1024), interpolation=cv2.INTER_AREA)
    Image.fromarray((np.sqrt(np.clip(a / 2, 0, 1)) * 255 + .5).astype('u1')).save(OUT / 'heaven.jpg', quality=90, subsampling=0); print('sun was', round(float(np.degrees(high))), 'degrees up; zenith', a[:60].mean((0, 1)).round(3), 'horizon', a[-120:-40].mean((0, 1)).round(3))


def leaves(folder):
    g = json.loads((folder / 'tree.gltf').read_text()); blob = (folder / 'island_tree_02.bin').read_bytes()
    def read(i): a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; kind = {5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; return np.frombuffer(blob, kind, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
    parts = []
    for p in g['meshes'][0]['primitives'][1:]:
        q = p['attributes']; name = g['materials'][p['material']]['name']; pic = np.asarray(Image.open(folder / f'textures/{name}_diff_1k.jpg').convert('RGB')) / 255.; F = read(p['indices']).reshape(-1, 3).astype(int); uv = read(q['TEXCOORD_0'])[F].mean(1)
        tone = pic[(uv[:, 1] % 1 * 1023).astype(int), (uv[:, 0] % 1 * 1023).astype(int)]; good = tone.sum(1) > .25; tone[~good] = tone[good].mean(0)       # a few leaves point at the empty part of their picture
        if 'branches' in name: tone = np.full_like(tone, .3) * [1, .86, .7]
        parts.append((read(q['POSITION'])[F].astype(float), read(q['NORMAL'])[F].mean(1), tone))
    T, N, C = (np.concatenate([p[i] for p in parts]) for i in range(3)); mid = T.mean(1); crown = mid.mean(0); N = N / (np.linalg.norm(N, axis=1)[:, None] + 1e-9); S, sheet = 1024, np.zeros((2048, 2048, 4)); rng = np.random.default_rng(4); wide = .36; made = 0
    for turn in rng.permutation(64):
        if made == 4: break
        a = turn / 64 * 2 * np.pi; out = np.array([np.cos(a), .25, np.sin(a)]); out /= np.linalg.norm(out); reach = (mid - crown) @ out; side = np.linalg.norm((mid - crown) - reach[:, None] * out, axis=1); near = side < .34
        if near.sum() < 2000: continue
        tip = np.quantile(reach[near], .985); up = out; view = np.cross(up, [0, 1, 0]); view /= np.linalg.norm(view); view = np.cross(view, up) * .9 + view * .4; view -= up * (view @ up); view /= np.linalg.norm(view); right = np.cross(up, view); base = crown + up * (tip - 2 * wide)
        x, y, z = ((T - base) @ v for v in (right, up, view)); ok = (np.hypot(x.mean(1), (y.mean(1) - wide) * 1) < wide * .93) & (abs(z.mean(1)) < .34)
        if ok.sum() < 3000: continue
        px, py = (x[ok] / (2 * wide) + .5) * S, (1 - y[ok] / (2 * wide)) * S; depth = z[ok].mean(1); order = np.argsort(depth); img = np.zeros((S, S, 3), 'f4'); mask = np.zeros((S, S), 'u1'); shade = .55 + .45 * (depth - depth.min()) / np.ptp(depth); tone = C[ok] ** 2.2 * (shade * (.8 + .4 * abs(N[ok] @ view)))[:, None]; pts = np.round(np.stack([px, py], 2) * 16).astype('i4')
        for i in order: cv2.fillConvexPoly(img, pts[i], tone[i].tolist(), cv2.LINE_8, 4); cv2.fillConvexPoly(mask, pts[i], 255, cv2.LINE_8, 4)
        r, c = divmod(made, 2); at = (slice(r * S, r * S + S), slice(c * S, c * S + S)); mean = img[mask > 0].mean(0); blur = cv2.GaussianBlur(np.dstack([img, mask / 255.]).astype('f4'), (0, 0), 9); fill = np.where(blur[..., 3:] > .02, blur[..., :3] / np.maximum(blur[..., 3:], 1e-4), mean); solid = (mask > 0)[..., None]; sheet[at] = np.dstack([np.where(solid, img, fill) / mean * .36, mask / 255.]); made += 1; print('twig', made, int(ok.sum()), 'pieces, covers', round(float((mask > 0).mean()), 2), 'colour', mean.round(3))
    small = cv2.resize(sheet, (1024, 1024), interpolation=cv2.INTER_AREA); small[..., 3] = np.clip(small[..., 3] * 1.35, 0, 1); Image.fromarray((np.clip(small, 0, 1) ** np.array([1 / 2.2] * 3 + [1]) * 255 + .5).astype('u1'), 'RGBA').save(OUT / 'leaf.png', optimize=True)


sky(Path(sys.argv[1])); leaves(Path(sys.argv[2]))
