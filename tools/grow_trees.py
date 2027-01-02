"""Grows branches and twigs for the four trees round the court, in place of the round crowns export_court.py leaves on them.

python tools/grow_trees.py      changes assets/court/court.bin and court.json. Run it once after export_court.py. It marks its work, so a second run does nothing.
Branches grow towards points scattered through the crown, as real ones grow towards light (Runions, "space colonization", 2007). Needs numpy."""
import json
from pathlib import Path
import numpy as np

OUT = Path(__file__).parent.parent / 'assets' / 'court'
ROW = np.dtype([('p', '<f4', 3), ('uv', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4), ('l', '<u2', 2)])
# The foot's x and z, the trunk's top, the crown's reach (x, up, z), how far it leans, the walls it keeps clear of, twigs.
TREES = [dict(at=(12.8, -18.4), top=3.05, reach=(1.65, 1.45, 1.9), lean=(-.35, .2), x=(10.2, 13.5), cards=1900), dict(at=(12.8, -4.63), top=3.1, reach=(1.7, 1.5, 1.8), lean=(-.3, -.15), x=(10.2, 13.5), cards=1900),
         dict(at=(12.8, -11.5), top=3.45, reach=(1.9, 1.55, 2.1), lean=(-.45, .1), x=(10.1, 13.5), cards=2500), dict(at=(-8.15, 8.48), top=2.5, reach=(1.7, 1.4, 1.7), lean=(.1, 0), x=(-10.5, -6.1), cards=1700)]
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

def crown(t, rng):
    """Points to grow towards: a few uneven masses of leaves with gaps between them."""
    reach, mid = np.array(t['reach']), np.array([t['at'][0] + t['lean'][0], t['top'] + t['reach'][1] * .66, t['at'][1] + t['lean'][1]]); n = 12; turn = np.arange(n) * 2.4 + rng.random() * 6; high = np.linspace(-.5, .8, n) + rng.normal(0, .08, n); out = np.sqrt(np.clip(1 - high ** 2, .1, 1)) * rng.uniform(.55, .85, n)
    lobes = mid + np.stack([np.cos(turn) * out, high, np.sin(turn) * out], 1) * reach; size = rng.uniform(.22, .4, n)[:, None] * reach * [1, .62, 1]; which = rng.choice(n, 1300, p=size.prod(1) / size.prod(1).sum())
    p = lobes[which] + unit(rng.normal(size=(1300, 3))) * rng.random((1300, 1)) ** .45 * size[which]; return p[(p[:, 0] > t['x'][0] + .2) & (p[:, 0] < t['x'][1] - .2) & (p[:, 1] > t['top'] - .55)], mid

def grow(t, goals, rng, step=.11):
    x, z = t['at']; nodes = [np.array([x, t['top'] - .75 + i * step, z]) for i in range(6)]; up = [-1, 0, 1, 2, 3, 4]; goals = goals.copy()
    for _ in range(90):
        N = np.array(nodes); far = np.linalg.norm(goals[:, None] - N[None], axis=2); near = far.argmin(1); goals, near, least = (a[far.min(1) > .19] for a in (goals, near, far.min(1)))
        if not len(goals): break
        for i in np.unique(near):
            way = unit(unit(goals[near == i] - N[i]).sum(0)); before = unit(N[i] - N[up[i]]) if up[i] >= 0 else np.array([0, 1, 0]); new = N[i] + unit(way + before * .45 + rng.normal(0, .16, 3) + [0, .06, 0]) * step
            if np.linalg.norm(np.array(nodes) - new, axis=1).min() > .05: nodes.append(new); up.append(int(i))
    N, up = np.array(nodes), np.array(up); load = np.zeros(len(N)); load[np.setdiff1d(np.arange(len(N)), up)] = 1
    for i in range(len(N) - 1, 0, -1): load[up[i]] += load[i]
    return N, up, load, .005 + .14 * ((load - 1) / max(load[0] - 1, 1)) ** .6       # a branch is as thick as all it carries

def tubes(N, up, r):
    """A tapered tube for every stretch of branch that can be seen."""
    tri, normal, uv = [], [], []
    for i in range(1, len(N)):
        if r[i] < .012: continue
        a, b = N[up[i]], N[i]; k = 6 if r[i] > .05 else 4 if r[i] > .025 else 3; along = b - a; back = a - N[up[up[i]]] if up[up[i]] >= 0 and up[i] > 0 else along; rings = []
        for way, c, q in ((along + back, a, r[up[i]] if r[up[i]] < r[i] * 1.5 else r[i] * 1.15), (along, b, r[i])):
            w = unit(way); s = unit(np.cross(w, [.13, .2, .97])); o = np.cross(w, s); ang = np.arange(k) / k * 2 * np.pi; n = np.cos(ang)[:, None] * s + np.sin(ang)[:, None] * o; rings.append((c + n * q, n))
        for j in range(k):
            m = (j + 1) % k; (A, na), (B, nb) = rings
            tri += [[A[j], A[m], B[m]], [A[j], B[m], B[j]]]; normal += [[na[j], na[m], nb[m]], [na[j], nb[m], nb[j]]]; uv += [[[j / k, 0], [(j + 1) / k, 0], [(j + 1) / k, .3]], [[j / k, 0], [(j + 1) / k, .3], [j / k, .3]]]
    return np.array(tri), np.array(normal), np.array(uv)

def open_sky(at, leaves, rng):
    """The share of sky a spot sees past the leaves above it."""
    ways = unit(np.abs(rng.normal(size=(14, 3))) ); ways[:, [0, 2]] *= rng.choice([-1, 1], (14, 2)); ways[:, 1] += .25; ways = unit(ways); out = np.zeros(len(at))
    for w in ways:
        for i in range(0, len(at), 400):
            d = leaves[None] - at[i:i + 400, None]; s = d @ w; off = (d * d).sum(2) - s * s; out[i:i + 400] += np.exp(-.13 * ((off < .035) & (s > .1)).sum(1))
    return out / len(ways)

def rows(p, n, uv, colour, sky, room):
    a = np.zeros(p.shape[:2], ROW); a['p'] = np.round(p, 4); a['uv'] = np.round(uv, 4); a['n'][..., :3] = np.round(n * 127); a['c'][..., :3] = colour; a['c'][..., 3] = np.clip(np.round(sky * 255), 0, 255); a['l'] = room; return a

if __name__ == '__main__':
    info = json.loads((OUT / 'court.json').read_text())
    if info.get('grown'): raise SystemExit('The trees are grown already.')
    raw = (OUT / 'court.bin').read_bytes(); n, m = info['points'], info['indices']; v = np.frombuffer(raw, ROW, n); ix = np.frombuffer(raw, '<u4', m, n * 32); solid, order = info['blockers']
    corners, order = np.frombuffer(raw, '<f4', solid * 3, n * 32 + m * 4).reshape(-1, 3), np.frombuffer(raw, '<u4', order, n * 32 + m * 4 + solid * 12); rng = np.random.default_rng(7)
    parts = {(q['kind'], q['back']): v[ix[q['start']:q['start'] + q['count']]].reshape(-1, 3) for q in info['parts']}; near = lambda a, t, far: np.hypot(*(a['p'].mean(1)[:, [0, 2]] - t['at']).T) < far; limbs = []
    for (kind, back), a in parts.items():       # the cards that stay are bushes and the creeper. They grow a little, to suit the scanned twigs
        if kind == 'leaf': six = a.reshape(-1, 6).copy(); mid = six['p'][:, [0, 1, 2, 5]].mean(1, keepdims=True); six['p'] = mid + (six['p'] - mid) * 1.3; parts[kind, back] = six.reshape(-1, 3)
    for t in TREES:
        back = t['at'][1] > .9; leaf, hull, plain = parts['leaf', back], parts['foliage', back], parts['plain', back]; old, lump = near(leaf, t, 2.7).reshape(-1, 2).any(1).repeat(2), near(hull, t, 2.5); tint = leaf[old]['c'][:, 0]
        stub = near(plain, t, 1.6) & (abs(plain['c'][:, 0, :3].astype(int) - [94, 77, 61]).max(1) < 4); print(t['at'], 'old cards', old.sum() // 2, 'lumps', lump.sum(), 'stubs', stub.sum()); bark, room = plain[stub]['c'][0, 0, :3], plain[stub]['l'][0, 0]; bright = np.percentile(tint[:, 3], 97) / 255
        goals, mid = crown(t, rng); N, up, load, r = grow(t, goals, rng); fine = np.flatnonzero(load < 3); ends = np.setdiff1d(fine, up); pick = np.concatenate([np.repeat(ends, 2), rng.choice(fine, max(0, t['cards'] - 2 * len(ends)))])
        at = N[pick] + rng.normal(0, .085, (len(pick), 3)) + unit(N[pick] - N[up[pick]]) * .1; at[:, 0] = np.clip(at[:, 0], t['x'][0], t['x'][1]); out = unit(unit((at - mid) / t['reach']) * .75 + unit(N[pick] - N[up[pick]]) * .35 + [0, .25, 0] + rng.normal(0, .28, at.shape))
        way = unit(out * .5 + rng.normal(0, .55, at.shape)); u = unit(np.cross(way, rng.normal(size=at.shape))); w = np.cross(way, u); half = rng.uniform(.15, .25, (len(at), 1)); square = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)]); card = np.stack([at + (u * i + w * j) * half for i, j in square], 1); fan = [0, 1, 2, 0, 2, 3]
        card[..., 0] = np.clip(card[..., 0], *t['x']) if not back else card[..., 0]; sky = open_sky(at, at, rng) * bright; colour = np.clip(tint[:, :3].mean(0) * rng.uniform(.82, 1.2, (len(at), 1)) * rng.uniform(.95, 1.05, (len(at), 3)), 0, 255)
        six = rows(card[:, fan], np.repeat(out[:, None], 6, 1), np.tile((square[fan] + 1) / 2, (len(at), 1, 1)), colour[:, None], sky[:, None], room); parts['leaf', back] = np.concatenate([leaf[~old], six.reshape(-1, 3)]); parts['foliage', back] = hull[~lump]
        p, normal, uv = tubes(N, up, r); dim = open_sky(p.mean(1), at, rng) * bright; parts['plain', back] = np.concatenate([plain[~stub], rows(p, normal, uv, bark, dim[:, None], room)]); limbs.append(p); print('  branches', len(N), 'sides', len(p), 'cards', len(at), 'high', at[:, 1].max().round(2), 'sky', np.percentile(sky, [10, 50, 90]).round(2))
    verts, index, table, base, start = [], [], [], 0, 0
    for q in info['parts']:
        a = parts[q['kind'], q['back']]
        if q['kind'] == 'leaf': a = a.reshape(-1, 6)[rng.permutation(len(a) // 2)]       # a weaker phone draws only the first cards, so they must come from every tree
        if not a.size: continue
        u, inv = np.unique(a.ravel(), return_inverse=True); verts.append(u.tobytes()); index.append(inv.ravel() + base); base += len(u); table.append({**q, 'start': start, 'count': a.size}); start += a.size
    extra = np.concatenate(limbs).reshape(-1, 3); corners, order = np.concatenate([corners, extra.astype('<f4')]), np.concatenate([order, np.arange(len(extra), dtype='<u4') + solid])
    info.update(points=base, indices=start, parts=table, blockers=[len(corners), len(order)], grown=True); (OUT / 'court.bin').write_bytes(b''.join(verts) + np.concatenate(index).astype('<u4').tobytes() + corners.tobytes() + order.astype('<u4').tobytes()); (OUT / 'court.json').write_text(json.dumps(info, separators=(',', ':'))); print('points', base, 'triangles', start // 3)
