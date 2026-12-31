"""Turn the generated player GLBs into one mesh and two pictures each.   python tools/pack_players.py <folder with Batter.glb, Bowler.glb, Umpire.glb>

tools/players/recipe.mjs holds the settings the players were generated from (ara3d, CC0 MakeHuman data). Needs numpy, pillow, scipy, embreex, trimesh.
Pictures: <name>-skin.jpg is colour. <name>-relief.jpg holds slopes in red and green, and in blue how solid a hair is or where a shirt is printed.
"""
import heapq, io, json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter
from trimesh.ray.ray_pyembree import RayMeshIntersector
import trimesh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

SRC, OUT = Path(sys.argv[1]), Path(__file__).resolve().parents[1] / 'assets/players'
SIZE = 2048
DROP = ('Teeth', 'Tongue', 'Skin details', 'laces', 'pocket', 'buttons', 'Epaulettes', 'creases')
# Where each piece sits in the picture (x, y, w, h), and the part of its own picture it is cut from (u0, v0, u1, v1).
FACE, ARMS, HANDS, MOUTH = ((0, 0, 778, 1413), (.62, .17, 1, .86)), ((784, 1072, 1024, 670), (0, 0, .77, .5)), ((784, 1748, 880, 300), (.35, .82, .79, 1)), ((1672, 1890, 130, 150), (0, .35, .46, .84))
BODY, SLEEVES = ((784, 0, 508, 1065), (.025, .325, .345, .985)), ((1298, 0, 328, 1016), (.715, .205, .925, .835))
LEGS, HAIR, SHOES = (1632, 0, 416, 1024), ((0, 1418, 390, 626), (0, 0, 1, 1)), ((394, 1418, 384, 626), (0, 0, 1, 1))
EYES, BROWS, LASHES, HAT = ((1814, 1072, 230, 230), (0, 0, 1, 1)), ((1814, 1306, 230, 230), (0, 0, 1, 1)), ((1814, 1540, 230, 230), (0, 0, 1, 1)), ((1814, 1774, 230, 270), (0, 0, 1, 1))
PLAIN = (1700, 1790)                                   # an empty spot: one colour, no relief
CLOTH, SKIN, FUR, EYE, SHOE = 0, 1, 2, 3, 4            # kinds of surface, read by lit() in src/scene.js
TINT = {'batter': (.80, .72, .66), 'bowler': (.70, .61, .54), 'umpire': (.84, .76, .70)}       # skin, warmed towards brown
NUMBER = {'batter': '7', 'bowler': '18', 'umpire': None}
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)


def sew(tops, pieces):
    """Join sleeves to the shirt, push it off the body, and close the small openings the source leaves under the arms."""
    spots, ways = np.concatenate([q['P'] for q in tops]), np.concatenate([q['N'] for q in tops]); own = np.concatenate([np.full(len(q['P']), i) for i, q in enumerate(tops)]); gap = lambda n: np.linalg.norm(spots[n[:, 0]] - spots[n[:, 1]], axis=1)
    rim, at = np.zeros(len(spots), bool), 0
    for q in tops:
        e = np.sort(np.concatenate([q['F'][:, [0, 1]], q['F'][:, [1, 2]], q['F'][:, [2, 0]]]), axis=1); u, c = np.unique(e, axis=0, return_counts=True); rim[at + u[c == 1].ravel()] = True; at += len(q['P'])
    near = cKDTree(spots).query_pairs(.014, output_type='ndarray'); close = gap(near) < 3e-4; i, j = near.T; seam = (own[i] != own[j]) & rim[i] & rim[j] & ~close; best = np.full(len(spots), 9.)
    np.minimum.at(best, i[seam], gap(near[seam])); np.minimum.at(best, j[seam], gap(near[seam])); near = near[close | seam & ((gap(near) <= best[i] + 1e-9) | (gap(near) <= best[j] + 1e-9))]       # edges of two different pieces, each to its nearest
    _, same = connected_components(coo_matrix((np.ones(len(near)), (near[:, 0], near[:, 1])), (len(spots), len(spots))), directed=False); n = same.max() + 1; many = np.bincount(same)[:, None]
    mean = lambda v: np.stack([np.bincount(same, v[:, k], n) for k in range(v.shape[1])], 1) / many
    P, N, first = mean(spots), mean(ways), np.unique(same, return_index=True)[1]; N /= np.linalg.norm(N, axis=1)[:, None] + 1e-9; P += N * .0035; J, W = np.concatenate([q['J'] for q in tops])[first], np.concatenate([q['W'] for q in tops])[first]; at, edges = 0, {}
    for q in tops:
        i = same[at:at + len(q['P'])]; at += len(i); q['P'], q['J'], q['W'] = P[i], J[i], W[i]
        for t in i[q['F']]:
            for a, b in zip(t, np.roll(t, -1)): edges[a, b] = edges.get((a, b), 0) + 1
    ahead = {b: a for (a, b) in edges if (b, a) not in edges}; done, new = set(), []
    for start in list(ahead):
        loop, x = [], start
        while x in ahead and x not in done and len(loop) < 40: done.add(x); loop.append(x); x = ahead[x]
        if len(loop) > 2 and P[loop, 1].min() > 1.2 and np.linalg.norm(P[loop[0]] - P[loop[-1]]) < .06 and np.linalg.norm(P[loop] - P[np.roll(loop, 1)], axis=1).sum() < .4: new += [(loop[0], loop[k], loop[k + 1]) for k in range(1, len(loop) - 1)]       # smaller than a neck or a cuff
    print('closed with', len(new), 'triangles')
    if new: u, inv = np.unique(np.array(new).ravel(), return_inverse=True); body = max(tops, key=lambda q: len(q['F'])); pieces.append(dict(uv=np.tile(np.array(PLAIN) / SIZE, (len(u), 1)), P=P[u], N=N[u], J=J[u], W=W[u], c=np.tile(body['c'][0], (len(u), 1)), kind=CLOTH, F=inv.reshape(-1, 3)))


def simplify(P, F, target):
    """Fewer triangles over the same corners (half-edge collapse, quadric error). Seams and borders stay."""
    F = F.copy(); n = len(P); alive = np.ones(len(F), bool); around = [set() for _ in range(n)]
    for i, f in enumerate(F):
        for v in f: around[v].add(i)
    N = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); area = np.linalg.norm(N, axis=1) + 1e-12; N /= area[:, None]
    q = np.concatenate([N, -(N * P[F[:, 0]]).sum(1)[:, None]], 1); K = q[:, :, None] * q[:, None] * area[:, None, None]; Q = np.zeros((n, 4, 4))
    for k in range(3): np.add.at(Q, F[:, k], K)
    count = {}
    for f in F:
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): e = (min(a, b), max(a, b)); count[e] = count.get(e, 0) + 1
    fixed = np.zeros(n, bool)
    for (a, b), c in count.items():
        if c != 2: fixed[a] = fixed[b] = True
    def cost(a, b): v = np.append(P[b], 1); return float(v @ (Q[a] + Q[b]) @ v) + 1e-7 * float(((P[a] - P[b]) ** 2).sum())
    heap = [(cost(a, b), int(a), int(b)) for e in count for a, b in (e, e[::-1]) if not fixed[a]]; heapq.heapify(heap); left = len(F)
    while heap and left > target:
        c, a, b = heapq.heappop(heap)
        if not around[a] or not around[b]: continue
        shared = around[a] & around[b]
        if len(shared) != 2: continue
        now = cost(a, b)
        if now > c * 1.0001 + 1e-12: heapq.heappush(heap, (now, a, b)); continue
        ring = lambda v: {int(w) for i in around[v] for w in F[i]} - {v}
        if len(ring(a) & ring(b)) != 2: continue
        flips = False
        for i in around[a] - shared:
            g = [b if v == a else v for v in F[i]]; m = np.cross(P[g[1]] - P[g[0]], P[g[2]] - P[g[0]]); l = np.linalg.norm(m)
            if l < 1e-10 or m @ N[i] < .35 * l: flips = True; break
        if flips: continue
        for i in shared:
            alive[i] = False; left -= 1
            for v in F[i]: around[v].discard(i)
        for i in list(around[a]):
            F[i][F[i] == a] = b; around[b].add(i); m = np.cross(P[F[i][1]] - P[F[i][0]], P[F[i][2]] - P[F[i][0]]); N[i] = m / (np.linalg.norm(m) + 1e-12)
        around[a] = set(); Q[b] += Q[a]
        for w in ring(b):
            if not fixed[w]: heapq.heappush(heap, (cost(w, b), w, b))
            if not fixed[b]: heapq.heappush(heap, (cost(b, w), b, w))
    return F[alive]


def raster(uv, F, values):
    """Spreads values from corners over the picture's own pixels, at half size."""
    S = SIZE // 2; out = np.zeros((S, S, values.shape[1]), 'f4'); hit = np.zeros((S, S), bool); T = uv[F] * S - .5; V = values[F]
    for t, v in zip(T, V):
        lo, hi = np.maximum(np.floor(t.min(0)).astype(int) - 1, 0), np.minimum(np.ceil(t.max(0)).astype(int) + 2, S)
        d = (t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (t[1, 1] - t[0, 1])
        if abs(d) < 1e-9 or (hi - lo).max() > 700: continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1])); a = ((x - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (y - t[0, 1])) / d; b = ((t[1, 0] - t[0, 0]) * (y - t[0, 1]) - (x - t[0, 0]) * (t[1, 1] - t[0, 1])) / d
        ok = (a > -.08) & (b > -.08) & (a + b < 1.08); out[y[ok], x[ok]] = v[0] + a[ok][:, None] * (v[1] - v[0]) + b[ok][:, None] * (v[2] - v[0]); hit[y[ok], x[ok]] = True
    return out, hit


def folds(w, h, back):
    """Slopes of trouser cloth over one leg panel: x from the middle seam outwards, y from the waist (top) to the shoe."""
    rng = np.random.default_rng(5 + back); x, y = np.meshgrid(np.linspace(0, .25, w), np.linspace(1.11, .06, h)); soft = lambda s, n=1.: n * (lambda g: g / np.abs(g).max())(gaussian_filter(rng.normal(0, 1, (h, w)), s))
    bump = lambda at, wide: np.exp(-((y - at) / wide) ** 2); a, b, c = soft((90, 14)), soft((26, 30)), soft((8, 34)); ridge = lambda p: (1 - np.abs(np.sin(p))) ** 1.6
    out = .0050 * a * np.clip((.95 - y) * 2.2, 0, 1) + .0022 * b
    out += .0052 * bump(.16, .13) * ridge(np.pi * y / .043 + 2.6 * a + 9 * (x - .1)) * (.6 + .6 * b)              # cloth stacks up on the shoe
    out += (.0060 if back else .0026) * bump(.52, .10) * ridge(np.pi * y / .036 + 2.2 * b + (14 if back else -8) * (x - .1)) * np.clip(1.15 - abs(x - .1) * 5, 0, 1)       # behind the knee
    r, t = np.hypot(x, y - .84), np.arctan2(y - .84, x + .01); out += .0042 * np.exp(-(r / .13) ** 2) * ridge(5.2 * t + 1.5 * b) * np.clip(r / .03, 0, 1)                # pulled from the crotch
    out += .0009 * c; out[abs(y - 1.075) < .0012] -= .0012; k = gaussian_filter(out, 1.6); gx, gy = np.gradient(k, .25 / w, axis=1), np.gradient(k, 1.05 / h, axis=0); shade = 1 + 9 * (k - gaussian_filter(k, 14)) / .004 * .02
    return gx, gy, shade


def pack(name):
    raw = next(SRC.glob(f'{name}.glb', case_sensitive=False) if sys.version_info > (3, 12) else (p for p in SRC.glob('*.glb') if p.stem.lower() == name)).read_bytes()
    n = struct.unpack('<I', raw[12:16])[0]; g, data = json.loads(raw[20:20 + n]), raw[28 + n:]

    def read(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; kind = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]; wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        assert not v.get('byteStride'); out = np.frombuffer(data, kind, a['count'] * wide, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, wide)
        return out / np.iinfo(out.dtype).max if a.get('normalized') else out

    def picture(t):
        if not t: return None
        v = g['bufferViews'][g['images'][g['textures'][t['index']]['source']]['bufferView']]; return Image.open(io.BytesIO(data[v.get('byteOffset', 0):][:v['byteLength']])).convert('RGBA')

    prims, mats = g['meshes'][0]['primitives'], g['materials']
    base_ = lambda m: picture(m['pbrMetallicRoughness'].get('baseColorTexture')); extra = next((base_(mats[p['material']]) for p in prims if mats[p['material']]['name'] == 'Skin details'), None)
    colour, relief = np.full((SIZE, SIZE, 3), 255, 'u1'), np.full((SIZE, SIZE, 3), (128, 128, 255), 'u1')

    def cut(img, spot):
        (x, y, w, h), (u0, v0, u1, v1) = spot; W, H = img.size; return (slice(y, y + h), slice(x, x + w)), np.asarray(img.crop((round(u0 * W), round(v0 * H), round(u1 * W), round(v1 * H))).resize((w, h), Image.LANCZOS))
    def place(uv, spot):
        (x, y, w, h), (u0, v0, u1, v1) = spot; return (np.clip((uv - [u0, v0]) / [u1 - u0, v1 - v0], .002, .998) * [w, h] + [x, y]) / SIZE

    pieces = []                                       # uv, position, normal, joints, weights, colour, kind, triangles
    for p in prims:
        m = mats[p['material']]; label = m['name']
        if any(d in label for d in DROP): continue
        used, F = np.unique(read(p['indices']).ravel(), return_inverse=True); F = F.reshape(-1, 3); a = {k: read(v)[used] for k, v in p['attributes'].items()}
        P, N, uv, J, W = a['POSITION'].astype(float), a['NORMAL'].astype(float), a['TEXCOORD_0'].astype(float), a['JOINTS_0'], a['WEIGHTS_0'].astype(float); tint = srgb(np.array(m['pbrMetallicRoughness'].get('baseColorFactor', [1, 1, 1, 1]))[:3]) * 255
        img, bumps, white = base_(m), picture(m.get('normalTexture')), np.array([255, 255, 255])
        def keep(q, uv, c, kind, F=F, P=P, N=N):          # q: which triangles
            u, inv = np.unique(F[q].ravel(), return_inverse=True); pieces.append(dict(uv=uv[u], P=P[u], N=N[u], J=J[u], W=W[u], c=np.tile(np.round(c), (len(u), 1)), kind=kind, F=inv.reshape(-1, 3)))
        if label == 'Skin':
            if extra: soft = np.asarray(extra.resize(img.size, Image.LANCZOS)).astype(float); soft = np.dstack([np.full(soft.shape[:2], c) for c in (38, 27, 22)] + [gaussian_filter(soft[..., 3], 1.3) * .6 * np.clip(gaussian_filter((soft[..., 3] > 20).astype(float), 26) * 2 - .75, 0, 1)]); img = Image.alpha_composite(img, Image.fromarray(soft.astype('u1')))       # stubble, without its speckle or its hard edge
            img = Image.fromarray((np.asarray(img)[..., :3] * np.array(TINT[name])).astype('u1')); mid = uv[F].mean(1); left = np.ones(len(F), bool)
            for spot in (FACE, HANDS, ARMS, MOUTH):
                u0, v0, u1, v1 = spot[1]; q = left & (uv[F] >= [u0 - .003, v0 - .003]).all((1, 2)) & (uv[F] <= [u1 + .003, v1 + .003]).all((1, 2)); left &= ~q; at, px = cut(img, spot); colour[at] = px
                # Pores and lines, from the light and dark of the skin picture itself.
                grey = px.astype(float).mean(2); fine = gaussian_filter(grey, .7) - gaussian_filter(grey, 5); relief[at][..., 0], relief[at][..., 1] = (np.clip(128 + s * 7 * np.gradient(fine, axis=k), 40, 215) for s, k in ((-1, 1), (1, 0)))
                if q.any(): keep(q, place(uv, spot), white, SKIN)
            print(name, 'skin triangles left out', left.sum())
        elif label in ('Hair', 'Eyebrows', 'Eyelashes'):
            spot = dict(Hair=HAIR, Eyebrows=BROWS, Eyelashes=LASHES)[label]; at, px = cut(img, spot); flat = px[..., :3].astype(float).mean(2, keepdims=True); rich = label == 'Hair'
            colour[at] = np.clip(flat / max(1, flat[px[..., 3] > 128].mean()) * 26 + [14, 9, 6], 0, 120) if rich else [22, 15, 12]; relief[at] = np.dstack([np.full(px.shape[:2], 128), np.full(px.shape[:2], 128), px[..., 3]])
            if rich: s = gaussian_filter(flat[..., 0], .6); relief[at][..., 0], relief[at][..., 1] = np.clip(128 - 1.1 * np.gradient(s, axis=1), 30, 225), np.clip(128 + 1.1 * np.gradient(s, axis=0), 30, 225)
            keep(np.ones(len(F), bool), place(uv, spot), white, FUR)
        elif label == 'Eyes': at, px = cut(img, EYES); colour[at] = np.clip(px[..., :3] * [.9, .86, .84], 0, 255); keep(np.ones(len(F), bool), place(uv, EYES), white, EYE)
        elif label == 'Shoes':
            at, px = cut(img, SHOES); c = px[..., :3].astype(float); grey = c.mean(2, keepdims=True); colour[at] = np.clip(grey + (c - grey) * .15 + 6, 0, 255); s = gaussian_filter(grey[..., 0], .8); relief[at][..., 0], relief[at][..., 1] = np.clip(128 - 1.6 * np.gradient(s, axis=1), 30, 225), np.clip(128 + 1.6 * np.gradient(s, axis=0), 30, 225); keep(np.ones(len(F), bool), place(uv, SHOES), white, SHOE)
        elif label == 'Hat': at, px = cut(img, HAT); colour[at] = np.clip(px[..., :3].mean(2, keepdims=True) * .55 + 150, 0, 240); relief[at] = np.dstack([cut(bumps, HAT)[1][..., :2], np.full(px.shape[:2], 255)]) if bumps else relief[at]; keep(np.ones(len(F), bool), place(uv, HAT), white, CLOTH)
        elif 'rousers' in label:                      # a front and a back panel, cut like real trousers; both legs share them
            front = N[F][..., 2].mean(1) > 0; x, y, w, h = LEGS; half = w // 2; tint = np.asarray(img)[..., :3].reshape(-1, 3).mean(0) if img else tint
            for back, q in ((0, front), (1, ~front)):
                gx, gy, shade = folds(half, h, back); at = (slice(y, y + h), slice(x + back * half, x + back * half + half)); l = np.sqrt(gx ** 2 + gy ** 2 + 1); relief[at] = np.dstack([128 - 127 * gx / l, 128 + 127 * gy / l, np.full(l.shape, 255)]); colour[at] = np.clip(236 * shade, 0, 255)[..., None]
                own = np.stack([x + back * half + 2 + np.clip(abs(P[:, 0]) / .25, 0, 1) * (half - 4), y + np.clip((1.11 - P[:, 1]) / 1.05, .002, .998) * h], 1) / SIZE; keep(q, own, tint, CLOTH)
        elif 'shirt' in label or 'sleeve' in label or 'collar' in label:
            tint = np.asarray(img)[..., :3].reshape(-1, 3).mean(0) if img else tint; trim = [0xf2, 0xc2, 0x30] if name == 'batter' else [0xf4, 0xf4, 0xf0]
            if 'hems' in label or bumps is None or bumps.size[0] < 1000: keep(np.ones(len(F), bool), np.tile(np.array(PLAIN) / SIZE, (len(uv), 1)), trim if 'hems' in label else tint, CLOTH); continue
            spot = BODY if uv[:, 0].max() < .5 else SLEEVES; at, px = cut(bumps, spot); w_, h_ = spot[0][2:]; X, Y = (np.clip(gaussian_filter(px[..., k].astype(float) - 128, 3.2) * 1.7, -105, 105) for k in (0, 1)); relief[at] = np.dstack([X + 128, Y + 128, np.full(X.shape, 255)])
            colour[at] = np.clip(236 - .5 * abs(X - gaussian_filter(X, 9)) - .5 * abs(Y - gaussian_filter(Y, 9)), 0, 255)[..., None]       # folds hold a little shade
            keep(np.ones(len(F), bool), place(uv, spot), trim if 'collar' in label else tint, CLOTH)
        else: keep(np.ones(len(F), bool), np.tile(np.array(PLAIN) / SIZE, (len(uv), 1)), tint, SHOE if 'leather' in label or 'sole' in label else CLOTH)

    # Shirts hang a little off the body, and skin right behind cloth is left out: it would only poke through.
    sew([q for q in pieces if q['kind'] == CLOTH and q['P'][:, 1].min() > .98], pieces)
    wear = np.concatenate([q['P'][q['F']] for q in pieces if q['kind'] == CLOTH]); over = RayMeshIntersector(trimesh.Trimesh(wear.reshape(-1, 3), np.arange(len(wear) * 3).reshape(-1, 3), process=False))
    for q in pieces:
        if q['kind'] != SKIN: continue
        o = q['P'] - q['N'] * .012; hit = over.intersects_first(o, q['N']); t = wear[np.maximum(hit, 0)]; nn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); under = (hit >= 0) & (((t[:, 0] - o) * nn).sum(1) / ((q['N'] * nn).sum(1) + 1e-12) < .06); q['F'] = q['F'][~under[q['F']].all(1)]
    # Shade where cloth, hair and skin sit close together: under the chin, inside the collar, round the ears.
    every = np.concatenate([q['P'][q['F']] for q in pieces]); ray = RayMeshIntersector(trimesh.Trimesh(every.reshape(-1, 3), np.arange(len(every) * 3).reshape(-1, 3), process=False)); rng = np.random.default_rng(1); seen_ = np.zeros((SIZE // 2, SIZE // 2)) + 1
    for q in pieces:
        n_, d = len(q['P']), rng.normal(0, 1, (64, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; clear = np.zeros(n_)
        for v in d:
            w = v + q['N'] * 1.02; w /= np.linalg.norm(w, axis=1)[:, None]; o = q['P'] + q['N'] * .004; hit = ray.intersects_first(o, w); far_ = np.full(n_, 9.); h_ = hit >= 0
            if h_.any(): t = every[hit[h_]]; nn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); far_[h_] = ((t[:, 0] - o[h_]) * nn).sum(1) / ((w[h_] * nn).sum(1) + 1e-12)
            clear += np.clip(abs(far_) / .12, 0, 1)
        q['ao'] = clear / 64
        if q['kind'] in (CLOTH, SKIN) and np.ptp(q['uv'], axis=0).max() > .01: a_, hit = raster(q['uv'], q['F'], q['ao'][:, None]); seen_[hit] = a_[hit][:, 0]
    seen_ = gaussian_filter(seen_, 1.2); shade = np.asarray(Image.fromarray((np.clip(.32 + .78 * seen_, 0, 1) * 255).astype('u1')).resize((SIZE, SIZE), Image.BILINEAR)) / 255.
    colour = np.clip(colour * shade[..., None] ** np.array([.8, 1, 1.05]), 0, 255).astype('u1')      # shade in skin and cloth stays warm
    # The number on the back, printed on the cloth.
    if NUMBER[name]:
        font = lambda s: ImageFont.truetype(str(next((OUT.parents[1] / 'node_modules/@expo-google-fonts/barlow-condensed').rglob('*700Bold.ttf'))), s); at = Image.new('L', (600, 700), 0); pen = ImageDraw.Draw(at); pen.text((300, 400), NUMBER[name], fill=255, font=font(420), anchor='mm'); print_ = np.asarray(at) / 255.
        for q in pieces:
            if q['kind'] != CLOTH or not ((q['uv'][:, 0] > 784 / SIZE) & (q['uv'][:, 0] < 1292 / SIZE) & (q['uv'][:, 1] < 1066 / SIZE)).all(): continue
            pos, hit = raster(q['uv'], q['F'], np.concatenate([q['P'], q['N']], 1)); X, Y, Z, nz = pos[..., 0], pos[..., 1], pos[..., 2], pos[..., 5]; ink = np.zeros(hit.shape)
            for cx, cy, tall, side in ((0, 1.30, .34, -1),):
                u = 300 - (X - cx) / tall * 700; v = 350 - (Y - cy) / tall * 700; ok = hit & (nz * side > .2) & (u > 0) & (u < 599) & (v > 0) & (v < 699); ink[ok] = np.maximum(ink[ok], print_[v[ok].astype(int), u[ok].astype(int)])
            big = np.asarray(Image.fromarray((ink * 255).astype('u1')).resize((SIZE, SIZE), Image.BICUBIC)) / 255.; relief[..., 2] = np.where(big > .02, 255 - 100 * big, relief[..., 2]).astype('u1')

    rows, index, lean, base = [], [], [], 0
    for q in pieces:
        k = len(q['P']); r = np.zeros(k, dtype=[('p', '<f4', 3), ('uv', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4), ('j', 'u1', 4), ('w', 'u1', 4)]); r['p'], r['uv'], r['j'] = q['P'], q['uv'], q['J']; r['n'][:, :3] = np.round(q['N'] / np.linalg.norm(q['N'], axis=1)[:, None] * 127); r['c'][:, :3], r['c'][:, 3] = q['c'], q['kind']
        w = np.round(q['W'] / q['W'].sum(1, keepdims=True) * 255).astype(int); w[np.arange(k), w.argmax(1)] += 255 - w.sum(1); r['w'] = w; rows.append(r); index.append(q['F'] + base)
        share = {CLOTH: .42, SHOE: .4, FUR: .6, EYE: 1, SKIN: .62}[q['kind']]; lean.append(simplify(q['P'], q['F'], int(len(q['F']) * share)) + base); base += k
    skin = g['skins'][0]; order = {j: i for i, j in enumerate(skin['joints'])}; parent = {c: i for i, o in enumerate(g['nodes']) for c in o.get('children', [])}
    joints = [dict(name=g['nodes'][j]['name'], parent=order.get(parent.get(j), -1), t=np.round(g['nodes'][j].get('translation', [0, 0, 0]), 5).tolist(), r=np.round(g['nodes'][j].get('rotation', [0, 0, 0, 1]), 5).tolist()) for j in skin['joints']]
    full, less = np.concatenate(index).ravel().astype('<u2'), np.concatenate(lean).ravel().astype('<u2'); assert base < 65536; blob = [np.concatenate(rows).tobytes(), full.tobytes(), less.tobytes()]
    if (len(blob[1]) + len(blob[2])) % 4: blob.append(b'\0\0')
    clips, at = [], sum(map(len, blob))
    for c in g.get('animations', []):
        tracks = []
        for ch in c['channels']:
            node, path = ch['target']['node'], ch['target']['path']; s = c['samplers'][ch['sampler']]
            if path not in ('rotation', 'translation') or path == 'translation' and g['nodes'][node]['name'] != 'Hips': continue
            values, times = read(s['output']).astype('<f4'), read(s['input']).astype('<f4').ravel()
            if np.ptp(values, axis=0).max() < 1e-4: values, times = values[:1], times[:1]
            tracks.append([g['nodes'][node]['name'], path, len(times), at]); chunk = times.tobytes() + values.tobytes(); blob.append(chunk); at += len(chunk)
        clips.append(dict(name=c['name'].lower(), tracks=tracks))
    (OUT / f'{name}.bin').write_bytes(b''.join(blob))
    (OUT / f'{name}.json').write_text(json.dumps(dict(stride=36, points=base, indices=len(full), lean=len(less), joints=joints, inverse=np.round(read(skin['inverseBindMatrices']), 6).ravel().tolist(), clips=clips), separators=(',', ':')))
    skin_, bumps_ = Image.fromarray(colour), Image.fromarray(relief)
    if name == 'umpire': skin_ = skin_.resize((1024, 1024), Image.LANCZOS)          # always seen from afar
    skin_.save(OUT / f'{name}-skin.jpg', quality=90, subsampling=0); bumps_.resize((1024, 1024), Image.LANCZOS).save(OUT / f'{name}-relief.jpg', quality=92, subsampling=0)
    print(name, base, 'points', len(full) // 3, 'triangles', len(less) // 3, 'lean', [(OUT / f'{name}{e}').stat().st_size >> 10 for e in ('.bin', '-skin.jpg', '-relief.jpg')], 'KB', [c['name'] for c in clips], sorted({tuple(q['c'][0].astype(int)) for q in pieces}))


if __name__ == '__main__':
    for who in sys.argv[2:] or ('batter', 'bowler', 'umpire'): pack(who)
