"""Cut the basketball court and what stands around it out of the Campus Passport model.

    python tools/export_court.py ../repo      (after `python build.py model` there; needs numpy, pillow, scipy, embreex, trimesh)

How much sky each spot can see is ray traced here and stored beside its colour. The phone adds the sun, so the time of day
can change. The app works in metres: the batter's stumps at the origin, the bowler 20.12 m away at -z.
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, zoom
from trimesh.ray.ray_pyembree import RayMeshIntersector
import trimesh

REPO, OUT = Path(sys.argv[1]).resolve(), Path(__file__).resolve().parents[1] / 'assets/court'
sys.path.insert(0, str(REPO / 'src'))
from walk import materials as M

UNIT = .16                              # metres in one plan unit, the model's own estimate
STUMPS, FLOOR = (361, 384), 1.42        # just in front of the hoop beside the badminton court
SKIP = ('Context', 'Street edge')
GROUND = ('Campus grounds', 'Main circulation', 'Car parking', 'Campus paths', 'Road edges')      # seen from above only, so they live in the picture
KIND = {M.PLASTER: 'plaster', M.BRICK: 'brick', M.CONCRETE: 'concrete', M.GRASS: 'grass', M.STONE: 'stone', M.GLASS: 'glass', M.FOLIAGE: 'foliage'}
KINDS = ['plain', 'plaster', 'brick', 'concrete', 'grass', 'stone', 'glass', 'foliage', 'leaf']
NEAR = (-8., 8., -24.4, 4.4)            # the court slab, x0 x1 z0 z1
FAR = (-62., 62., -92., 32.)
CREASE, PITCH, SIDE, ROPE = 1.22, 20.12, 6.4, 22.56
rng = np.random.default_rng(3)


def place(p):
    return np.stack([STUMPS[0] - p[..., 0], p[..., 1] - FLOOR, STUMPS[1] - p[..., 2]], -1) * UNIT


def show(c):
    """Linear colour the way screens show it."""
    return np.clip(c, 0, 1) ** (1 / 2.2)


def noise(h, w, cell, octaves=4):
    out = np.zeros((h, w)); amp = 1
    for _ in range(octaves):
        g = rng.random((max(2, int(h / cell)) + 2, max(2, int(w / cell)) + 2))
        z = zoom(g, ((h + cell) / g.shape[0] + 1, (w + cell) / g.shape[1] + 1), order=1)[:h, :w]
        out += amp * (z - .5); amp *= .55; cell = max(1.5, cell / 2.2)
    return out


class Light:
    def __init__(self, tris):
        self.ray = RayMeshIntersector(trimesh.Trimesh(tris.reshape(-1, 3), np.arange(len(tris) * 3).reshape(-1, 3), process=False))

    def blocked(self, o, d):
        return np.concatenate([self.ray.intersects_any(o[i:i + 2_000_000], d[i:i + 2_000_000]) for i in range(0, len(o), 2_000_000)]) if len(o) else np.zeros(0, bool)

    def sky(self, p, n, rays=96):
        """Share of the open sky that reaches points with normals, 0 to 1."""
        m = len(p); o = p + n * .015
        u, v = rng.random((rays, 1)), rng.random((rays, 1)); r, a = np.sqrt((np.arange(rays)[:, None] + u) / rays), 2 * np.pi * v
        t = np.where(abs(n[:, :1]) > .9, [[0, 1., 0]], [[1., 0, 0]]); b1 = np.cross(n, t); b1 /= np.linalg.norm(b1, axis=1)[:, None]; b2 = np.cross(n, b1)
        seen = np.zeros(m)
        for k in range(rays):
            d = b1 * (r[k] * np.cos(a[k]))[:, None] + b2 * (r[k] * np.sin(a[k]))[:, None] + n * np.sqrt(1 - r[k] ** 2)[:, None]
            up = d[:, 1] > 0; clear = np.zeros(m, bool); clear[up] = ~self.blocked(o[up], d[up]); seen += clear * (.75 + .5 * d[:, 1])
        return np.clip(seen / rays / 1.08, 0, 1)


def relief(tex, strength):
    """A picture's bumps as red and green slopes, and its light and dark in blue."""
    grey = tex.mean(2); g = gaussian_filter(grey, .8, mode='wrap'); high = g - gaussian_filter(grey, 24, mode='wrap')
    dx, dy = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) * strength, (np.roll(high, -1, 0) - np.roll(high, 1, 0)) * strength
    long_ = np.sqrt(dx * dx + dy * dy + 1); return np.stack([.5 - dx / long_ * .5, .5 - dy / long_ * .5, np.clip(grey / grey.mean() * .5, 0, 1)], -1)


def main():
    d = np.load(REPO / 'build/model/display.npz')
    groups = json.loads((REPO / 'build/model/groups.json').read_text(encoding='utf-8'))
    v, f, col = d['vertices'] * 665. + [759, 0, 512], d['faces'], d['colors']
    code = M.assign(d['vertices'], f, col, d['kind'], groups, d['smooth'])[:, 0]
    t = v[f]; lo, hi = t.min(1), t.max(1)
    keep = (hi[:, 0] > -40) & (lo[:, 0] < 760) & (hi[:, 2] > 180) & (lo[:, 2] < 960); flat = np.zeros(len(f), bool)
    cursor = 0
    for name, _, _, size in groups:
        part = slice(cursor, cursor + size)
        keep[part] &= not name.startswith(SKIP)
        flat[part] = name.startswith(GROUND)
        if name.startswith('Court corner'):         # the wire netting becomes one see-through picture
            keep[part] &= ~((abs(col[f[part, 0]][:, :3].astype(int) - [0x5d, 0x5a, 0x58]).max(1) < 3) & (hi[part, 1] - lo[part, 1] < 28))
        cursor += size
    f, t, flat = f[keep], t[keep], flat[keep]
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); ok = np.linalg.norm(n, axis=1) > 1e-6
    f, t, flat, n = f[ok], t[ok], flat[ok], n[ok]
    units = {k: p['units'] for k, p in json.loads((REPO / 'assets/textures/textures.json').read_text())['patches'].items()}
    kind = np.array([KINDS.index(KIND.get(k, 'plain')) for k in code[f[:, 0]]])
    p = place(t); albedo = (col[f][..., :3] / 255.) ** 2.2
    light = Light(p)

    # Ground pictures: look straight down, then light what is seen.
    def ground(box, w, h, detail):
        x, z = np.meshgrid(box[0] + (np.arange(w) + .5) / w * (box[1] - box[0]), box[2] + (np.arange(h) + .5) / h * (box[3] - box[2]))
        o = np.stack([x.ravel(), np.full(x.size, .32), z.ravel()], 1); hit = np.concatenate([light.ray.intersects_first(o[i:i + 2_000_000], np.tile([0, -1., 0], (len(o[i:i + 2_000_000]), 1))) for i in range(0, len(o), 2_000_000)])
        c = np.where((hit >= 0)[:, None], albedo[np.maximum(hit, 0)].mean(1), [.17, .2, .1]).reshape(h, w, 3)
        s = 4 if detail else 2; ph, pw = h // s, w // s; gx, gz = x[s // 2::s, s // 2::s], z[s // 2::s, s // 2::s]
        q = np.stack([gx.ravel(), np.full(gx.size, .02 if detail else -.18), gz.ravel()], 1); L = light.sky(q, np.tile([0, 1., 0], (len(q), 1)), 64).reshape(ph, pw); L = gaussian_filter(L, 1.2)
        return x, z, c, L

    x, z, c, L = ground(NEAR, 2048, 3072, True); h, w = x.shape
    grain, stain = rng.normal(0, 1, (h, w)), noise(h, w, 420, 6)
    worn = 1 + .035 * gaussian_filter(grain, .7) * 2 + .22 * stain; speck = gaussian_filter(rng.random((h, w)), .8); worn *= 1 - .25 * (speck < np.quantile(speck, .012))
    crack = abs(noise(h, w, 520, 5) - .04); worn *= 1 - .35 * np.exp(-(crack / .0016) ** 2) * (noise(h, w, 700, 2) > .1)
    joint = np.minimum(abs((x + 100.7) % 3.6 - 1.8), abs((z + 100.2) % 3.6 - 1.8)); worn *= 1 - .22 * np.exp(-(joint / .009) ** 2)
    c = c * np.array([.62, .60, .57]) * worn[..., None]        # weathered, not freshly poured
    def paint(mask, tint, wear=.0):
        a = np.clip(mask, 0, 1)[..., None] * np.clip(1 - wear * (stain * 2.2 + .5 + .25 * grain), .15, 1)[..., None]; c[:] = c * (1 - a) + np.array(tint) * a
    edge = lambda a, half, soft=.009: np.clip((half - abs(a)) / soft + .5, 0, 1)
    band = lambda a, b, u: np.clip((u - a) / .009 + .5, 0, 1) * np.clip((b - u) / .009 + .5, 0, 1)
    for s in (-1, 1): paint(edge(x - s * SIDE, .05) * band(-ROPE, 2.72, z), (.80, .56, .06), .5)
    paint(edge(z + ROPE, .07) * edge(x, SIDE + .05), (.82, .80, .74), .35); paint(edge(z - 2.72, .05) * edge(x, SIDE + .05), (.80, .56, .06), .5)
    mat = edge(x, 1.36) * band(-PITCH - 1.25, 1.25, z)
    weave = 1 + .13 * np.sin(z * 2 * np.pi / .034) * np.sin(x * 2 * np.pi / .034) + .09 * gaussian_filter(grain, 1) * 3 + .22 * noise(h, w, 160, 4)
    use = np.exp(-((x) / .55) ** 2) * (np.exp(-((z + 6) / 2.2) ** 2) + np.exp(-((z + 1.6) / 1.1) ** 2) + np.exp(-((z + 18.9) / 1.2) ** 2))
    shade = 1 - .35 * np.exp(-(np.maximum(abs(x) - 1.36, 0) / .02) ** 2) * band(-PITCH - 1.27, 1.27, z) * (abs(x) > 1.36); c *= shade[..., None]
    c[:] = c * (1 - mat[..., None]) + np.array([.335, .19, .088]) * (weave * (1 - .2 * use))[..., None] * mat[..., None]
    for z0, s in ((0, -1), (-PITCH, 1)):
        paint(edge(z - z0, .025) * edge(x, 1.32), (.8, .78, .72), .3); paint(edge(z - z0 - s * CREASE, .025) * edge(x, 1.36), (.8, .78, .72), .3)
        for q in (-1.32, 1.32): paint(edge(x - q, .025) * band(min(z0 - s * .2, z0 + s * 1.8), max(z0 - s * .2, z0 + s * 1.8), z), (.8, .78, .72), .3)
    for q in (-.89, .89): paint(edge(x - q, .018) * band(-CREASE, 0, z), (.8, .78, .72), .4)      # wide guides
    OUT.mkdir(parents=True, exist_ok=True); [q.unlink() for q in OUT.glob('*.jpg')]
    save = lambda a, name, q=88: Image.fromarray((a * 255 + .5).astype('u1')).save(OUT / name, quality=q)
    save(show(c), 'floor.jpg'); save(L, 'floor-sky.jpg', 90)
    x, z, c, L = ground(FAR, 2048, 2048, False); h, w = x.shape
    c *= (1 + .3 * noise(h, w, 90, 5) + .06 * rng.normal(0, 1, (h, w)))[..., None]; save(show(c), 'ground.jpg', 84); save(L, 'ground-sky.jpg', 88)

    # Everything that stands up. Drop floors now in the pictures, then what no camera can see.
    up = n[:, 1] / np.linalg.norm(n, axis=1); inside = (p[..., 0].min(1) > -8.2) & (p[..., 0].max(1) < 8.2) & (p[..., 2].min(1) > -24.6) & (p[..., 2].max(1) < 5)
    solid = ~flat & ~((abs(up) > .95) & (p[..., 1].max(1) < .02) & (inside | (p[..., 1].max(1) < -.2)))
    f, t, n, p, kind, albedo = (a[solid] for a in (f, t, n, p, kind, albedo))
    size = np.linalg.norm(p - np.roll(p, 1, 1), axis=2).max(1); spot_ = p.mean(1); near_ = (abs(spot_[:, 0] - 3) < 34) & (abs(spot_[:, 2] + 17) < 38)
    block = p[near_ & (size > .45) & (kind != KINDS.index('foliage'))]
    normal = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); normal /= np.linalg.norm(normal, axis=1)[:, None]
    axis = abs(n).argmax(1); uv = np.zeros((len(p), 3, 2))
    for i, name in enumerate(KINDS):
        for a, pick in ((0, [2, 1]), (1, [0, 2]), (2, [0, 1])):
            q = (kind == i) & (axis == a); uv[q] = t[q][:, :, pick] / units.get(name, (10, 10))
    eyes = np.concatenate([rng.uniform([-7.5, .6, -21], [7.5, 5, 7], (60, 3)), [[.42, 2.65, 6.3], [2.6, 1.75, -4.4], [-4, 1.2, -3], [4, 1.2, -3], [-.9, 2.3, -25.4], [.9, 2.6, -25.4], [5.5, 4.5, -24.6], [-5.5, 4.5, -24.6]]])
    # A triangle half hidden behind a skirting still shows, so its corners count as well as its middle.
    SPOTS = [[1 / 3] * 3, [.9, .05, .05], [.05, .9, .05], [.05, .05, .9], [.48, .48, .04], [.04, .48, .48], [.48, .04, .48]]
    def seen(p, normal):
        out = np.zeros(len(p), bool)
        for m, e in ((np.einsum('k,ikj->ij', w, p), e) for w in SPOTS for e in eyes):
            q = np.flatnonzero(~out); dv = e - m[q]; far = np.linalg.norm(dv, axis=1)[:, None]; dv /= far
            side = np.sign((normal[q] * dv).sum(1))[:, None]; o = m[q] + normal[q] * side * .012
            hit = light.ray.intersects_first(o + dv * .001, dv); reach = np.full(len(q), np.inf); h_ = hit >= 0
            if h_.any():
                tri = light_tris[hit[h_]]; nn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); reach[h_] = ((tri[:, 0] - o[h_]) * nn).sum(1) / ((dv[h_] * nn).sum(1) + 1e-12)
            out[q[reach > far[:, 0] - .05]] = True
        return out
    light_tris = light.ray.mesh.triangles.view(np.ndarray)
    longest = lambda p: np.linalg.norm(p - np.roll(p, 1, 1), axis=2).max(1)
    away = lambda p: np.linalg.norm(np.maximum(abs(p.mean(1) - [0, 1, -9]) - [7, 1, 13], 0), axis=1)
    big = longest(p) > .0035 * away(p); keep = big.copy(); keep[big] = seen(p[big], normal[big]) | (longest(p[big]) > 3)
    p, uv, albedo, normal, kind = (a[keep] for a in (p, uv, albedo, normal, kind)); print('kept', len(p))
    while True:                      # split long edges so shadows have somewhere to land
        e = np.linalg.norm(p - np.roll(p, -1, 1), axis=2); k = e.argmax(1); long_ = e.max(1) > np.maximum(1.5, away(p) * .16)
        if not long_.any(): break
        def cut(a):
            r = np.arange(long_.sum()); q = a[long_]; A, B, C = q[r, k[long_]], q[r, (k[long_] + 1) % 3], q[r, (k[long_] + 2) % 3]; m = (A + B) / 2
            return np.concatenate([a[~long_], np.stack([A, m, C], 1), np.stack([m, B, C], 1)])
        same = lambda a: np.concatenate([a[~long_], a[long_], a[long_]])
        p, uv, albedo, normal, kind = cut(p), cut(uv), cut(albedo), same(normal), same(kind)
    keep = seen(p, normal); p, uv, albedo, normal, kind = (a[keep] for a in (p, uv, albedo, normal, kind)); print('split', len(p))
    toward = (normal * (np.array([0, 2.5, -4]) - p.mean(1))).sum(1); face = np.where((toward < 0)[:, None], -normal, normal)      # light the side that is looked at
    inner = p * .97 + p.mean(1, keepdims=True) * .03
    key, first, back = np.unique(np.round(np.concatenate([inner.reshape(-1, 3) * 40, np.repeat(face, 3, 0) * 4], 1)), axis=0, return_index=True, return_inverse=True)
    lit = light.sky(inner.reshape(-1, 3)[first], np.repeat(face, 3, 0)[first], 48)[back.ravel()].reshape(-1, 3)
    # A corner buried in a pillar or another wall is black, and would smear over the whole triangle. Use the middle's light there.
    middle = light.sky(p.mean(1), face, 40)[:, None]; o, dv = inner.reshape(-1, 3) + np.repeat(face, 3, 0) * .004, np.repeat(face, 3, 0); hit = light.ray.intersects_first(o, dv); tri = light_tris[np.maximum(hit, 0)]; nn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    buried = ((hit >= 0) & (((tri[:, 0] - o) * nn).sum(1) / ((dv * nn).sum(1) + 1e-12) < .3)).reshape(-1, 3); lit = np.where(buried, middle, lit); print('buried corners', buried.sum())
    colour, sky = show(albedo), lit; faces = np.repeat(face[:, None], 3, 1)
    # Leaves: small see-through cards over the simple crowns, turned to the light like the crown they grow on.
    crown = np.flatnonzero((kind == KINDS.index('foliage')) & (away(p) < 42)); q = p[crown]; nq = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); area = np.linalg.norm(nq, axis=1) / 2; total = min(7000, int(area.sum() / .055)); pick = rng.choice(len(crown), total, p=area / area.sum())
    r, m = np.sqrt(rng.random((total, 1))), rng.random((total, 1)); at = q[pick, 0] * (1 - r) + q[pick, 1] * r * (1 - m) + q[pick, 2] * r * m; out = face[crown][pick]; at = at + out * rng.uniform(-.05, .12, (total, 1))
    way = out * .55 + rng.normal(0, .55, (total, 3)); way /= np.linalg.norm(way, axis=1)[:, None]; u = np.cross(way, rng.normal(0, 1, (total, 3))); u /= np.linalg.norm(u, axis=1)[:, None]; w = np.cross(way, u); wide = (np.clip(np.sqrt(area[pick]) * .55, .16, .42) * rng.uniform(.8, 1.25, total))[:, None]
    corner = [(-1, -1), (1, -1), (1, 1), (-1, 1)]; card = np.stack([at + (u * i + w * j) * wide for i, j in corner], 1); tip = np.array([[(i + 1) / 2, (j + 1) / 2] for i, j in corner]); order = [[0, 1, 2], [0, 2, 3]]
    glow = np.clip(show(albedo[crown][pick].mean(1)) * rng.uniform(.85, 1.25, (total, 1)), 0, 1); high_ = light.sky(at + out * .15, out, 24)
    for o_ in order:
        p, uv, normal = np.concatenate([p, card[:, o_]]), np.concatenate([uv, np.tile(tip[o_], (total, 1, 1))]), np.concatenate([normal, out]); kind = np.concatenate([kind, np.full(total, KINDS.index('leaf'))])
        faces, colour, sky = np.concatenate([faces, np.repeat(out[:, None], 3, 1)]), np.concatenate([colour, np.repeat(glow[:, None], 3, 1)]), np.concatenate([sky, np.repeat(high_[:, None], 3, 1)])
    print('leaf cards', total)
    behind = p[..., 2].min(1) > .9                          # hidden while the camera stands behind the batter
    uv -= np.floor(uv.min(1) + 1e-6)[:, None]
    parts, verts, index, base, start = [], [], [], 0, 0
    for i, name in enumerate(KINDS):
        for b in (False, True):
            q = (kind == i) & (behind == b)
            if not q.any(): continue
            rows = np.zeros(q.sum() * 3, dtype=[('p', '<f4', 3), ('uv', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4)])
            rows['p'], rows['uv'] = np.round(p[q].reshape(-1, 3), 4), np.round(uv[q].reshape(-1, 2), 4)
            rows['n'][:, :3], rows['c'][:, :3], rows['c'][:, 3] = np.round(faces[q].reshape(-1, 3) * 127), np.round(colour[q].reshape(-1, 3) * 255), np.round(sky[q].ravel() * 255)
            u, inv = np.unique(rows, return_inverse=True); verts.append(u.tobytes()); index.append(inv.ravel() + base); base += len(u)
            parts.append(dict(kind=name, back=b, start=start, count=int(q.sum() * 3))); start += int(q.sum() * 3)
    index = np.concatenate(index).astype('<u4'); corners, order = np.unique(np.round(block.reshape(-1, 3), 2).astype('<f4'), axis=0, return_inverse=True); order = order.ravel().astype('<u4')
    (OUT / 'court.bin').write_bytes(b''.join(verts) + index.tobytes() + corners.tobytes() + order.tobytes()); print('blockers', len(block))
    for name in {k['kind'] for k in parts}:                  # each picture only varies the stored colour
        src = REPO / f'assets/textures/{name}.jpg'
        if src.exists():
            tex = np.asarray(Image.open(src).convert('RGB').resize((512, 512), Image.LANCZOS)) / 255.; Image.fromarray((relief(tex, {'brick': 5, 'stone': 6, 'grass': 4}.get(name, 3)) * 255 + .5).astype('u1')).save(OUT / f'{name}.jpg', quality=90, subsampling=0)
    # One leaf cluster, and cloud noise that repeats without a seam.
    big = Image.new('RGBA', (512, 512), (120, 120, 120, 0)); pen = ImageDraw.Draw(big); q = np.random.default_rng(11)
    for _ in range(46):
        a, d = q.random() * 6.283, 200 * np.sqrt(q.random()); cx, cy, turn, long_, tone = 256 + d * np.cos(a), 256 + d * np.sin(a), a + q.normal(0, .7), q.uniform(34, 56), int(q.uniform(85, 165))
        rim = [(cx + np.cos(turn) * k * long_ - np.sin(turn) * side * long_ * .34 * (1 - k * k) ** .8, cy + np.sin(turn) * k * long_ + np.cos(turn) * side * long_ * .34 * (1 - k * k) ** .8) for side, ks in ((1, np.linspace(-1, 1, 9)), (-1, np.linspace(1, -1, 9))) for k in ks]
        pen.polygon(rim, fill=(tone, tone, tone, 255)); pen.line([(cx - np.cos(turn) * long_, cy - np.sin(turn) * long_), (cx + np.cos(turn) * long_, cy + np.sin(turn) * long_)], fill=(min(255, tone + 28),) * 3 + (255,), width=3)
    big.resize((256, 256), Image.LANCZOS).save(OUT / 'leaf.png', optimize=True)
    cloud, amp = np.zeros((512, 512)), 1.
    for cells in (4, 8, 16, 32, 64, 128): g = rng.random((cells, cells)); cloud += amp * zoom(np.pad(g, 2, mode='wrap'), 512 / cells, order=3, mode='grid-wrap', grid_mode=True)[1024 // cells:1024 // cells + 512, 1024 // cells:1024 // cells + 512]; amp *= .55
    cloud = (cloud - cloud.min()) / np.ptp(cloud); save(cloud, 'cloud.jpg', 88)
    # Solid shapes for the ball.
    spot = lambda x, z: [round(float(a), 3) for a in place(np.array([x, FLOOR, z], float))[[0, 2]]]
    wall = lambda x: 326 + (321 - x) * 29 / 148 + 2.3
    lines = [[(284, 408), (306, 408), (306, 538)], [(179, wall(179)), (299.6, wall(299.6)), (318, 346), (345, 350.6), (411, 350.6)]]
    walls = [dict(a=spot(*a), b=spot(*b), top=4.25, bounce=.22, kind='fence') for line in lines for a, b in zip(line, line[1:])]
    nets = [dict(a=w_['a'], b=w_['b']) for w_ in walls]
    for x, z, w, h, c, s in json.loads((REPO / 'build/walk/world.json').read_text(encoding='utf-8'))['sites']:
        if 60 < x < 640 and 225 < z < 760:
            q = [(x + i * w * c - j * h * s, z + i * w * s + j * h * c) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            walls += [dict(a=spot(*q[k]), b=spot(*q[(k + 1) % 4]), top=10.7 if (x, z) == (237, 451) else 8.5, bounce=.45, kind='wall') for k in range(4)]       # H Block is taller
    lift = lambda y: round((y - FLOOR) * UNIT, 3)
    for z, s in ((367, 1), (525, -1)):
        walls += [dict(a=spot(355.5, z + 6 * s), b=spot(366.5, z + 6 * s), bottom=lift(19), top=lift(25.85), bounce=.55, kind='board'), dict(a=spot(360.2, z - 4 * s), b=spot(361.8, z - 4 * s), top=lift(21), bounce=.45, kind='post')]
    rims = [dict(at=[0, round((20.2 - FLOOR) * UNIT, 3), spot(361, z + 8 * s)[1]], r=round(1.43 * UNIT, 3)) for z, s in ((367, 1), (525, -1))]
    walls.append(dict(a=[-30, -36.5], b=[20, -36.5], top=1.6, bounce=.4, kind='wall'))
    steps = [dict(z=spot(361, z)[1], y=lift(y)) for z, y in ((530, .93), (536.5, 0))]
    (OUT / 'court.json').write_text(json.dumps(dict(stride=28, points=base, indices=len(index), parts=parts, nets=nets, near=NEAR, far=FAR, walls=walls, steps=steps, rims=rims, blockers=[len(corners), len(order)])))
    print(len(index) // 3, 'triangles', base, 'points', (OUT / 'court.bin').stat().st_size, 'bytes'); print([(p_['kind'], p_['back'], p_['count'] // 3) for p_ in parts]); print({q.name: q.stat().st_size for q in OUT.glob('*.jpg')})


if __name__ == '__main__':
    main()
