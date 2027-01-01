"""Gives the packed players clothes that hang like cloth.   python tools/drape.py [batter bowler umpire]      (needs numpy, pillow)

MakeHuman's trousers fit like tights and its shirt is tucked in at the waist. This widens the trousers, lets them fold and break on the shoe, and hangs the shirt outside them.
Run it once after tools/pack_players.py. It marks the .json, so a second run does nothing.
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / 'assets/players'
SHIRT, LEGS = {'batter': 0x11376a, 'bowler': 0xa7222a, 'umpire': 0xf3f3ef}, {'batter': 0x192e51, 'bowler': 0x7c1920, 'umpire': 0x1c2025}
PANEL = (1632, 0, 416, 1024)                    # the trousers' place in the 2048 picture: front and back side by side (see pack_players.py)
step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


def blur(a, sigma):
    """A soft blur, mirrored at the borders. sigma: one number, or one for down and one for across."""
    for axis, s in enumerate(np.broadcast_to(sigma, 2)):
        r = int(s * 3) + 1; g = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, 'symmetric'), g / g.sum(), 'valid'), axis, a)
    return a


def cloth(h, w, seed):
    """Height of loose cloth over one leg panel, waist at the top: slack folds that run down and across, and cloth stacked at the knee and the shoe."""
    rng = np.random.default_rng(seed); noise = lambda *s: (lambda g: g / g.std())(blur(rng.normal(0, 1, (h, w)), s)); y = np.linspace(0, 1, h)[:, None]; x = np.linspace(0, 1, w)[None]
    ridge = lambda p: 1 - np.sqrt(np.sin(p) ** 2 + .03); out = .35 * noise(70, 16)
    for lean, turns, much in ((1.1, 2.6, .8), (-.8, 3.4, .6)): out += much * ridge(np.pi * (turns * x + lean * 3.2 * y) + 1.5 * noise(70, 30)) * np.clip(.5 + .5 * noise(60, 24), 0, 1.3)
    for at, wide, much, turns in ((.56, .055, .8, 15), (.95, .055, 1.0, 19)): out += much * np.exp(-((y - at) / wide) ** 2) * ridge(np.pi * turns * y + 2.4 * noise(34, 40) + 2 * x) * np.clip(.6 + .5 * noise(24, 26), 0, 1.3)
    return blur(out, 2.2)


def drape(name):
    info = json.loads((OUT / f'{name}.json').read_text())
    if info.get('draped'): return print(name, 'is already draped')
    raw = bytearray((OUT / f'{name}.bin').read_bytes()); n, W = info['points'], info['stride']; kind = np.dtype([('p', '<f4', 3), ('uv', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4), ('j', 'u1', 4), ('w', 'u1', 4)]); r = np.frombuffer(raw, kind, n).copy(); tris = np.frombuffer(raw, '<u2', info['indices'], n * W).reshape(-1, 3)
    colour = (r['c'][:, 0].astype(int) << 16) | (r['c'][:, 1].astype(int) << 8) | r['c'][:, 2]; fabric = r['c'][:, 3] == 0; P = r['p'].astype(float); legs = fabric & (colour == LEGS[name])
    bone = {j['name']: np.linalg.inv(np.array(info['inverse'][i * 16:i * 16 + 16]).reshape(4, 4).T)[:3, 3] for i, j in enumerate(info['joints'])}; id_ = {j['name']: i for i, j in enumerate(info['joints'])}; tall = bone['Hips'][1] / .96
    arms = [id_[s + b] for s in ('Left', 'Right') for b in ('Arm', 'ForeArm', 'Shoulder')]; main = r['j'][np.arange(n), r['w'].argmax(1)]; shirt = fabric & (colour == SHIRT[name]) & ~np.isin(main, arms); was = P.copy()

    # Trousers: a straight tube round each leg, never narrower than a real pair, with slack in it.
    low = P[legs, 1].min()
    for side, s in (('Left', 1), ('Right', -1)):
        hip, knee, foot = (bone[side + b] for b in ('UpLeg', 'Leg', 'Foot')); q = np.flatnonzero(legs & (P[:, 0] * s >= 0)); y = P[q, 1]; t = np.clip((hip[1] - y) / (hip[1] - knee[1]), 0, 1)[:, None]; u = np.clip((knee[1] - y) / (knee[1] - foot[1]), 0, 1.3)[:, None]
        mid = hip + (knee - hip) * t + (foot - knee) * u; mid[:, 2] -= .006; d = P[q] - mid; d[:, 1] = 0; l = np.linalg.norm(d, axis=1) + 1e-9; a = np.arctan2(d[:, 0] * s, d[:, 2]); h = y / tall
        wide = np.interp(h, [.08, .3, .5, .66, .8, .9], [.079, .078, .083, .096, .104, .1] if name == 'batter' else [.092, .091, .092, .1, .106, .1]) * tall ** .5; k = 1 - step(.84, .93, h)       # a batter's are strapped in under his pads
        slack = .0055 * np.sin(2 * a + h * 21 + s) + .004 * np.sin(3 * a - h * 34 + 2 * s) + .005 * np.exp(-((h - .15) / .07) ** 2) * np.sin(h * 130 + 1.5 * np.sin(a + s)) + .004 * np.exp(-((h - .5) / .06) ** 2) * np.sin(h * 105 + 2 * np.cos(a)); out = np.maximum(l + .006, wide * (1 + .04 * np.cos(2 * a)))
        P[q] += d / l[:, None] * ((out + slack - l) * k + .006 * (1 - k))[:, None]; P[q, 1] -= .022 * step(.2, .08, h); P[q, 0] = np.where(h < .86, s * np.maximum(P[q, 0] * s, .004 + .02 * step(.84, .7, h)), P[q, 0])

    # The shirt: let out at the waist and hung down over the hips. Its new edge moves with the trousers underneath, so the two never cross.
    waist = P[shirt, 1].min(); _, same = np.unique(np.round(was * 2e4).astype(int), axis=0, return_inverse=True); same = same.ravel(); sides, many = np.unique(np.sort(same[tris[shirt[tris].all(1)]][:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1), axis=0, return_counts=True)
    rim = np.isin(same, sides[many == 1]) & shirt & (P[:, 1] < waist + .1); P[shirt & ~rim, 1] = np.maximum(P[shirt & ~rim, 1], waist + .012); P[rim, 1] = waist       # an even hem
    q = np.flatnonzero(shirt & (P[:, 1] < waist + .24)); k = step(waist + .24, waist, P[q, 1]); P[q, 1] -= .165 * tall * k; mid = np.array([0, bone['Hips'][2] + .012]); flat = P[q][:, [0, 2]] - mid; l, a = np.linalg.norm(flat, axis=1), np.arctan2(flat[:, 0], flat[:, 1])
    body = P[legs]; round_ = body[:, [0, 2]] - mid; rb, ab = np.linalg.norm(round_, axis=1), np.arctan2(round_[:, 0], round_[:, 1]); edge = np.zeros(len(q)); turns = np.linspace(-np.pi, np.pi, 49)[:-1]
    for i in range(len(q)): near = (abs(np.angle(np.exp(1j * (ab - turns[:, None])))) < .3) & (abs(body[:, 1] - P[q[i], 1]) < .05); most = np.where(near, rb, 0).max(1); soft = np.exp(-.5 * (np.angle(np.exp(1j * (turns - a[i]))) / .22) ** 2); edge[i] = (most * soft).sum() / soft.sum()
    fall = .007 * np.sin(5 * a + 1) * k + .003 * np.sin(8 * a + 2) * k; out = np.maximum(l + .016 * k, edge + .022) + fall; P[q, 0], P[q, 2] = mid[0] + np.sin(a) * out, mid[1] + np.cos(a) * out
    gap = np.linalg.norm(P[q][:, None] - P[legs][None], axis=2); near = gap.argsort(1)[:, :48]; gap = np.take_along_axis(gap, near, 1); J, WT = r['j'][legs], r['w'][legs].astype(float) / 255
    for i, v in enumerate(q):
        mixed = np.zeros(len(info['joints'])); np.add.at(mixed, r['j'][v], r['w'][v] / 255. * (1 - k[i])); share = 1 / (gap[i] + .03); share /= share.sum()
        for m, g in zip(near[i], share): np.add.at(mixed, J[m], WT[m] * g * k[i])
        best = np.argsort(-mixed)[:4]; w = np.round(mixed[best] / mixed[best].sum() * 255).astype(int); w[0] += 255 - w.sum(); r['j'][v], r['w'][v] = best, w

    # Light falls by the new shape. Corners in one place share a normal, also across the seams of the picture.
    moved = np.linalg.norm(P - was, axis=1) > 1e-5; T = tris[fabric[tris].all(1)]; turn = lambda p: np.cross(p[T[:, 1]] - p[T[:, 0]], p[T[:, 2]] - p[T[:, 0]]); old = r['n'][:, :3].astype(float); face = turn(P) * np.sign((turn(was) * old[T].sum(1)).sum(1))[:, None]; N = np.zeros((same.max() + 1, 3))
    for c in range(3): np.add.at(N, same[T[:, c]], face)
    N = N[same]; l = np.linalg.norm(N, axis=1); ok = moved & fabric & (l > 1e-12); r['n'][ok, :3] = np.round(N[ok] / l[ok, None] * 127); r['p'] = P; raw[:n * W] = r.tobytes(); (OUT / f'{name}.bin').write_bytes(raw)

    # Folds in the picture, in place of the even rings.
    x, y, w, h = PANEL; half = w // 2; skin, relief = (Image.open(OUT / f'{name}-{k}.jpg').convert('RGB') for k in ('skin', 'relief')); S, R = np.asarray(skin).astype(float).copy(), np.asarray(relief).astype(float).copy()
    for t in tris[(shirt & (was[:, 1] < waist + .09))[tris].all(1)]:       # the shade of the waistband it was tucked into goes
        z = S.shape[0]; a, b = np.floor(r['uv'][t].min(0) * z).astype(int), np.ceil(r['uv'][t].max(0) * z).astype(int) + 1; S[a[1]:b[1], a[0]:b[0]] = np.maximum(S[a[1]:b[1], a[0]:b[0]], 196)
    for back in (0, 1):
        rise = cloth(h, half, 11 + back) * .0021; gy, gx = np.gradient(rise, 1.05 / h, .25 / half); long = np.sqrt(gx ** 2 + gy ** 2 + 1); crease = np.clip((rise - blur(rise, 12)) / .0021, -1.5, 1.5)
        for px, made in ((R, np.dstack([128 - 127 * gx / long, 128 + 127 * gy / long, np.full(rise.shape, 255.)])), (S, np.repeat(np.clip(222 + 20 * crease, 0, 255)[..., None], 3, 2))):
            z = px.shape[0] / 2048; at = tuple(slice(round(a * z), round(b * z)) for a, b in ((y, y + h), (x + back * half, x + back * half + half))); size = (at[1].stop - at[1].start, at[0].stop - at[0].start); px[at] = np.asarray(Image.fromarray(made.clip(0, 255).astype('u1')).resize(size, Image.LANCZOS))
    Image.fromarray(S.astype('u1')).save(OUT / f'{name}-skin.jpg', quality=90, subsampling=0); Image.fromarray(R.astype('u1')).save(OUT / f'{name}-relief.jpg', quality=92, subsampling=0)
    info['draped'] = True; (OUT / f'{name}.json').write_text(json.dumps(info, separators=(',', ':'))); print(name, 'moved', int(moved.sum()), 'corners, the furthest', round(float(np.linalg.norm(P - was, axis=1).max()), 3), 'm; hem', round(float(P[q, 1].min()), 2), 'trousers from', round(float(P[legs, 1].min()), 2), 'was', round(float(low), 2))


if __name__ == '__main__':
    for who in sys.argv[1:] or ('batter', 'bowler', 'umpire'): drape(who)
