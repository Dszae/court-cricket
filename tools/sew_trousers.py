"""Gives the packed players trousers with folds from a simulated cloth, and the tailoring of a real pair.   python tools/sew_trousers.py [batter bowler umpire]      (needs numpy, pillow)

Run it once after tools/fit_players.py. It marks the .json, so a second run does nothing. The cloth is a tube hung from the hip round a slightly bent leg, a little too long, so it bunches behind the knee and breaks on the shoe as trousers do.
The folds are measured from the leg's own line, so they fit the straight resting leg. Large ones move the mesh, small ones go into the slopes.
"""
import json, sys
import numpy as np
from PIL import Image
from drape import OUT, LEGS, PANEL, blur, step

ROW = np.dtype([('p', '<f4', 3), ('uv', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4), ('j', 'u1', 4), ('w', 'u1', 4)])
NA, NY, TOP, END = 48, 112, .9, .11       # cloth corners round and down, and the heights it spans, in metres on a figure with hips at .96
SPAN = 4.3       # how much of the way round each panel covers, in radians: more than half, because the two overlap
WIDE = lambda y, slim: np.interp(y, [.1, .3, .5, .66, .8, .9], [.082, .079, .083, .096, .104, .104] if slim else [.083, .084, .089, .099, .106, .104])
LEG = lambda y: np.interp(y, [.08, .13, .3, .42, .52, .66, .8, .9], [.066, .05, .062, .057, .064, .079, .092, .097])


def hang(slim, seed=3, twist=.9):
    """Radius of the hung cloth at (height, angle). Angle 0 is the front and a quarter turn is the outer side."""
    rng = np.random.default_rng(seed); a = np.arange(NA) / NA * 2 * np.pi; y = np.linspace(TOP, END, NY); dy = (TOP - END) / (NY - 1); back = np.clip(-np.cos(a), 0, 1); front = np.clip(np.cos(a), 0, 1); wave = lambda s, much: (lambda q: q / q.std() * much)(blur(np.tile(rng.normal(size=(NY, NA)), (1, 3)), s)[:, NA:2 * NA])
    wide = WIDE(y, slim)[:, None]; R = wide * (1 + wave((5, 3), .025)); home = y[:, None] * np.ones(NA); P = np.stack([np.sin(a) * R, home, np.cos(a) * R], -1); bump = lambda at, s: np.exp(-((y - at) / s) ** 2)[:, None]; patch = np.clip(1 + wave((8, 5), .8), 0, 2.8)
    # How much longer the cloth is than the leg: worn in behind the knee, stacked above the shoe, a little at the top of the thigh.
    round_ = 2 * np.pi * wide / NA * (1 + .02 * patch); long_ = dy * (1 + patch * (.012 + bump(.51, .05) * (.025 + .1 * back) + step(.34, .14, y)[:, None] * (.06 + .05 * front) + bump(.84, .05) * .035 * front)); skew = np.hypot(round_[:-1], long_[1:]); lean = twist * .035 * np.sin(y * 9)[:-1, None]
    old, pin = P.copy(), P[0].copy(); rows, cols = np.arange(NY)[:, None], np.arange(NA)[None]

    def pull(A, B, rest, hard):       # A and B: the two ends
        d = P[B] - P[A]; l = np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9; m = d * (1 - rest[..., None] / l) * .5 * hard; P[A] += m; P[B] -= m
    for t in range(110):
        v = (P - old) * .8; old[:] = P; P[:] = P + v
        for _ in range(7):
            for s in (0, 1):
                c = np.arange(s, NA, 2); pull((rows, c), (rows, (c + 1) % NA), round_[:, c], .9); r = np.arange(s, NY - 1, 2)[:, None]; pull((r, cols), (r + 1, cols), long_[r[:, 0] + 1], .9)
                pull((r, cols), (r + 1, (cols + 1) % NA), (skew * (1 + lean))[r[:, 0]], .4); pull((r, cols), (r + 1, (cols - 1) % NA), (skew * (1 - lean))[r[:, 0]], .4)       # cut a little off the grain, so it pulls round the leg
            for span, hard in ((2, .2), (4, .1)):       # cloth resists sharp folds
                for k in (0, span):
                    for e in range(span): c = np.arange(k + e, NA, 2 * span); pull((rows, c), (rows, (c + span) % NA), round_[:, c] * span * .985, hard); r = np.arange(k + e, NY - span, 2 * span)[:, None]; pull((r, cols), (r + span, cols), long_[r[:, 0] + 1] * span, hard)
            rad = np.hypot(P[..., 0], P[..., 2]); goal = np.maximum(rad + (wide - rad) * .012, LEG(P[..., 1]) + .002); P[..., 0] *= goal / rad; P[..., 2] *= goal / rad; P[..., 1] += (home - P[..., 1]) * .022; P[0] = pin       # rubbing on the leg keeps every row near its own height
    # Radius over height and angle.
    ang, rad, high = np.arctan2(P[..., 0], P[..., 2]) % (2 * np.pi), np.hypot(P[..., 0], P[..., 2]), P[..., 1]
    H, A = 320, 256; grid, much = np.zeros((H, A)), np.zeros((H, A)); fine = lambda q: np.repeat(np.repeat(q, 4, 0), 4, 1)
    def dense(q, wrap=False):       # four times as many corners, in straight steps
        q = np.concatenate([q, q[:, :1] + (2 * np.pi if wrap else 0)], 1); i = np.linspace(0, NY - 1, NY * 4); k = np.minimum(i.astype(int), NY - 2); g = (i - k)[:, None]; q = q[k] * (1 - g) + q[k + 1] * g; j = np.linspace(0, NA, NA * 5)[:-1]; m = np.minimum(j.astype(int), NA - 1); h = (j - m)[None]; return q[:, m] * (1 - h) + q[:, m + 1] * h
    order = np.unwrap(np.unwrap(ang, axis=1), axis=0); hh, aa, rr = dense(high), dense(order, True) % (2 * np.pi), dense(rad); i, j = np.clip(((TOP - hh) / (TOP - END) * (H - 1)).round().astype(int), 0, H - 1), (aa / 2 / np.pi * A).astype(int) % A
    np.add.at(grid, (i, j), rr); np.add.at(much, (i, j), 1); wide = lambda q, s: blur(np.concatenate([q[:, -40:], q, q[:, :40]], 1), s)[:, 40:-40]; thin = wide(much, 1.1); out = np.where(thin > .02, wide(grid, 1.1) / np.maximum(thin, .02), WIDE(np.linspace(TOP, END, H), slim)[:, None])
    flat = wide(out, (16, 22)); d = wide(out - flat, 1.6); strong = np.sqrt(wide(d ** 2, 11)); return flat + d * 1.7 * step(.0006, .0021, strong)       # the faint ripple between real folds is only the grid of the cloth


def sample(R, y, a):
    """Reads the folds at any height and angle."""
    H, A = R.shape; i = np.clip((TOP - y) / (TOP - END) * (H - 1), 0, H - 1.001); j = (a % (2 * np.pi)) / 2 / np.pi * A; i0, j0 = i.astype(int), j.astype(int) % A; f, g = i - i0, j - j.astype(int); j1 = (j0 + 1) % A
    return (R[i0, j0] * (1 - g) + R[i0, j1] * g) * (1 - f) + (R[i0 + 1, j0] * (1 - g) + R[i0 + 1, j1] * g) * f


def sew(name):
    info = json.loads((OUT / f'{name}.json').read_text())
    if info.get('sewn'): return print(name, 'is already sewn')
    raw = bytearray((OUT / f'{name}.bin').read_bytes()); n, W = info['points'], info['stride']; r = np.frombuffer(raw, ROW, n).copy(); tris = np.frombuffer(raw, '<u2', info['indices'], n * W).reshape(-1, 3); colour = (r['c'][:, 0].astype(int) << 16) | (r['c'][:, 1].astype(int) << 8) | r['c'][:, 2]; legs = (r['c'][:, 3] == 0) & (colour == LEGS[name])
    bone = {j['name']: np.linalg.inv(np.array(info['inverse'][i * 16:i * 16 + 16]).reshape(4, 4).T)[:3, 3] for i, j in enumerate(info['joints'])}; tall = bone['Hips'][1] / .96; P = r['p'].astype(float); was = P.copy(); slim = name == 'batter'; folds = hang(slim); turn3 = lambda q: np.concatenate([q[:, -40:], q, q[:, :40]], 1); soft = blur(turn3(folds), (5, 5))[:, 40:-40]

    way = np.zeros(n)
    # The mesh follows the large folds from the thigh down. The waist stays as it was, under the shirt.
    for side, s in (('Left', 1), ('Right', -1)):
        hip, knee, foot = (bone[side + b] for b in ('UpLeg', 'Leg', 'Foot')); q = np.flatnonzero(legs & (P[:, 0] * s >= 0)); y = P[q, 1]; t = np.clip((hip[1] - y) / (hip[1] - knee[1]), 0, 1)[:, None]; u = np.clip((knee[1] - y) / (knee[1] - foot[1]), 0, 1.3)[:, None]; mid = hip + (knee - hip) * t + (foot - knee) * u; mid[:, 2] -= .006
        d = P[q] - mid; d[:, 1] = 0; l = np.linalg.norm(d, axis=1) + 1e-9; a = np.arctan2(d[:, 0] * s, d[:, 2]); way[q] = a; h = y / tall; k = step(.84, .7, h) * (1 - .8 * step(-.35, -.8, np.sin(a)) * step(.6, .78, h)); P[q] += d / l[:, None] * ((sample(soft, h, a) * tall ** .5 - l) * k)[:, None]; P[q, 0] = np.where(h < .84, s * np.maximum(P[q, 0] * s, .004 + .02 * step(.84, .7, h)), P[q, 0])
    # The picture goes round the leg by angle, so that seams run straight down it. Front and back overlap at the sides.
    front = r['uv'][:, 0] * 2048 < PANEL[0] + PANEL[2] / 2; q = np.flatnonzero(legs); a = np.where(front[q], round_to(way[q], 0), np.pi - round_to(way[q], np.pi)); r['uv'][q, 0] = (PANEL[0] + np.where(front[q], 0, PANEL[2] / 2) + 2 + np.clip(a / SPAN + .5, 0, 1) * (PANEL[2] / 2 - 4)) / 2048
    # Under the shirt they are drawn in, or a bent back pushes them through it.
    shirt = (r['c'][:, 3] == 0) & ~legs & (P[:, 1] > bone['Hips'][1] - .2) & (P[:, 1] < bone['Hips'][1]) & (abs(P[:, 0]) < .3); hem = np.median(P[shirt][P[shirt][:, 1] < P[shirt][:, 1].min() + .03][:, 1]); waist = legs & (P[:, 1] > hem); P[waist] *= 1 - np.array([.13, 0, .2]) * step(hem + .005, hem + .05, P[waist, 1])[:, None]
    # So is the shirt's turned-in hem, whose upper edge lay level with the outside and showed through it.
    way_in = P[:, [0, 2]] - [0, .01]; way_in /= np.linalg.norm(way_in, axis=1, keepdims=True) + 1e-9; lip = shirt & (P[:, 1] < hem + .09) & ((r['n'][:, [0, 2]] * way_in).sum(1) < 0); rolled = lip & (P[:, 1] > hem + .012); near = np.array([not rolled[v] or np.linalg.norm(P[shirt & ~lip] - P[v], axis=1).min() < .003 for v in range(n)]); P[rolled & ~near] -= (way_in[rolled & ~near] * .018) @ np.array([[1, 0, 0], [0, 0, 1]])
    _, same = np.unique(np.round(was * 2e4).astype(int), axis=0, return_inverse=True); same = same.ravel(); T = tris[legs[tris].all(1)]; turn = lambda p: np.cross(p[T[:, 1]] - p[T[:, 0]], p[T[:, 2]] - p[T[:, 0]]); face = turn(P) * np.sign((turn(was) * r['n'][T, :3].astype(float).sum(1)).sum(1))[:, None]; N = np.zeros((same.max() + 1, 3))
    for c in range(3): np.add.at(N, same[T[:, c]], face)
    N = N[same]; l = np.linalg.norm(N, axis=1); ok = legs & (l > 1e-12); r['n'][ok, :3] = np.round(N[ok] / l[ok, None] * 127); r['p'] = P; raw[:n * W] = r.tobytes();

    # The picture. Each panel runs from the inner seam (left) to the outer one (right), and its height on the body runs straight down it.
    x0, y0, w, h = PANEL; half = w // 2; skin, relief = (np.asarray(Image.open(OUT / f'{name}-{k}.jpg').convert('RGB')).astype(float).copy() for k in ('skin', 'relief')); fit = np.polyfit(r['uv'][legs, 1] * 2048, was[legs, 1] / tall, 1); high = np.polyval(fit, np.arange(h) + y0)[:, None] * np.ones(half); across = (np.arange(half) + .5)[None] / half * np.ones((h, 1)); rng = np.random.default_rng(5)
    for back in (0, 1):
        ang = (across - .5) * SPAN; ang = np.pi - ang if back else ang; fine = sample(folds - soft + .2 * (soft - soft.mean(1, keepdims=True)), np.clip(high, END, TOP), ang); fade = step(.9, .8, high); drag = blur(rng.normal(size=(h, half)), (26, 7)); drag /= drag.std(); rise = fine * fade + drag * .0011 * (1 - .6 * fade)
        cut = np.zeros_like(rise); stitch = np.zeros_like(rise); px = SPAN * .095 / half       # metres across one spot
        line = lambda d, wide: np.exp(-(d / wide) ** 2)
        side = abs(across - .5 - np.pi / 2 / SPAN) * half * px; inner = abs(across - .5 + np.pi / 2 / SPAN) * half * px; cut -= .0016 * line(side - .002, .0016); cut += .0012 * line(side - .006, .0035); dash = (np.sin(high * 2 * np.pi / .005) > -.3); stitch += line(side - .0095, .0011) * dash; cut -= .0008 * line(inner, .0016)       # the seams
        hem = high - high[was_low(r, legs, y0, h)][0]; cut += .0011 * step(.03, .026, hem); cut -= .0012 * line(hem - .028, .0016); stitch += line(hem - .0245, .0011) * (np.sin(across * half * px * 2 * np.pi / .005) > -.3)
        if back: box = (abs(across - .52) < .2) & (high < .86); lip = line(high - .845, .0016) * (abs(across - .52) < .22); cut -= .0016 * lip; cut += .0009 * line(high - .839, .004) * (abs(across - .52) < .22); stitch += line(high - .8335, .0011) * (abs(across - .52) < .22) * dash
        else: slant = (np.pi / 2 / SPAN + .5 - across) * half * px - .012 - np.clip(high - .74, 0, .2) * .32; lip = (high > .74) & (high < .92); cut -= .0018 * line(slant, .0018) * lip; cut += .0012 * line(slant - .005, .004) * lip; stitch += line(slant - .009, .0011) * lip * dash
        rise = rise + cut; gy, gx = np.gradient(rise, abs(fit[0]), px); long = np.sqrt(gx ** 2 + gy ** 2 + 1); low_ = rise - blur(rise, 14); crease = np.clip(low_ / .0022, -2.2, 1.2); ink = (.85 * step(.0085, .0065, side) * (name != 'umpire')); tone = np.clip(224 + 17 * crease - 26 * stitch - 30 * np.clip(-cut / .0016, 0, 1), 0, 255)
        weave = rng.normal(0, 2.2, tone.shape); slopes = np.dstack([128 - 127 * gx / long * .9, 128 + 127 * gy / long * .9, 255 - 100 * ink])
        for px_, made in ((relief, slopes), (skin, np.repeat((tone + weave)[..., None], 3, 2))):
            z = px_.shape[0] / 2048; at = tuple(slice(round(a * z), round(b * z)) for a, b in ((y0, y0 + h), (x0 + back * half, x0 + back * half + half))); size = (at[1].stop - at[1].start, at[0].stop - at[0].start); px_[at] = np.asarray(Image.fromarray(made.clip(0, 255).astype('u1')).resize(size, Image.LANCZOS))
    # The shoe's own photo was packed flat: its holes, laces and panels get their depth back.
    shoe = lambda q: tuple(slice(round(a * q.shape[0] / 2048), round(b * q.shape[0] / 2048)) for a, b in ((1418, 2044), (394, 778))); c = skin[shoe(skin)]; grey = blur(c.mean(2), 1); near = grey - blur(grey, 9); skin[shoe(skin)] = np.clip((c - 128) * .94 + 126 + near[..., None] * .75, 6, 236)
    gy, gx = np.gradient(grey); to = relief[shoe(relief)]; to[..., :2] = np.asarray(Image.fromarray(np.dstack([128 - 3.4 * gx, 128 + 3.4 * gy, 0 * gx]).clip(20, 235).astype('u1')).resize(to.shape[1::-1], Image.LANCZOS))[..., :2]
    Image.fromarray(skin.astype('u1')).save(OUT / f'{name}-skin.jpg', quality=90, subsampling=0); Image.fromarray(relief.astype('u1')).save(OUT / f'{name}-relief.jpg', quality=92, subsampling=0); (OUT / f'{name}.bin').write_bytes(raw); info['sewn'] = True; (OUT / f'{name}.json').write_text(json.dumps(info, separators=(',', ':')))
    print(name, 'folds', round(float((folds - soft).std() * 1000), 1), 'mm, mesh moved up to', round(float(np.linalg.norm(P - was, axis=1).max()), 3), 'm, radius', soft.min().round(3), soft.max().round(3))


def round_to(a, mid):
    """The same angle, within half a turn of mid."""
    return mid + (a - mid + np.pi) % (2 * np.pi) - np.pi


def was_low(r, legs, y0, h):
    """The picture row where the trousers end."""
    return np.array([min(h - 1, int(np.percentile(r['uv'][legs, 1] * 2048, 99.5)) - y0)])


if __name__ == '__main__':
    for who in sys.argv[1:] or LEGS: sew(who)
