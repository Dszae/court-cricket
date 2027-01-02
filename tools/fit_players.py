"""Gives the packed players photo-scanned heads, arms, hands and shirts.   python tools/fit_players.py <folder with the Rocketbox files>      (needs numpy, pillow)

The figures are Microsoft Rocketbox's Sports_Male_01 to 03 (MIT). Run tools/read_fbx.mjs on the same folder first, and this once after tools/drape.py.
Trousers, shoes, hat, bones and movement stay as they were. The new parts are bent from their own resting pose into the one the bones were made for. Every print on the football shirt is left out: only its shape and folds are used.
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from drape import OUT, SHIRT, LEGS, blur, step

SRC = Path(sys.argv[1])
WHO = {'batter': (2, 'm301', (184, 138, 110), '7', .5), 'bowler': (1, 'm021', (170, 124, 97), '18', .5), 'umpire': (2, 'm301', (160, 116, 92), None, .8)}       # figure, its pictures, mean colour of the face, number, how light the hair stays
# Where each piece sits in the 2048 picture (x, y, w, h), and the part of its own picture it is cut from (u0, v0, u1, v1). The trousers, shoes, hat and the plain spot keep their places.
HEAD, TOP = ((0, 0, 1020, 1412), (0, 0, 1, 1)), ((1028, 0, 600, 1124), (.265, .01, .735, .925))
ARMS = (((784, 1418, 400, 626), (0, .585, .3, 1)), ((1188, 1130, 440, 640), (.7, .585, 1, 1)))
ROW = np.dtype([('p', '<f4', 3), ('uv', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4), ('j', 'u1', 4), ('w', 'u1', 4)])
unit = lambda v: v / np.linalg.norm(v)


def names():
    """Rocketbox's bones in the game's words. The rest of the face moves with the head."""
    out = {'Bip01_Pelvis': 'Hips', 'Bip01_Spine': 'Spine', 'Bip01_Spine1': 'Spine1', 'Bip01_Spine2': 'Spine2', 'Bip01_Neck': 'Neck', 'Bip01_LEye': 'LeftEye', 'Bip01_REye': 'RightEye'}
    for a, b in (('L', 'Left'), ('R', 'Right')):
        for x, y in (('Clavicle', 'Shoulder'), ('UpperArm', 'Arm'), ('Forearm', 'ForeArm'), ('Hand', 'Hand'), ('Thigh', 'UpLeg'), ('Calf', 'Leg')): out[f'Bip01_{a}_{x}'] = b + y
        for i, f in enumerate(('Thumb', 'Index', 'Middle', 'Ring', 'Pinky')):
            for k, end in enumerate(('', '1', '2')): out[f'Bip01_{a}_Finger{i}{end}'] = f'{b}Hand{f}{k + 1}'
    return out


NAMES = names()


def frame(way, pole):
    x = unit(way); z = unit(np.cross(x, pole)); return np.stack([x, np.cross(z, x), z], 1)


def figure(i):
    rows = np.fromfile(SRC / f'man{i}.raw', '<f4').reshape(-1, 17); bones = json.loads((SRC / f'man{i}.json').read_text()); return rows, [b[0] for b in bones], np.array([b[1] for b in bones])


def fit(rows, labels, spots, bone):
    """Moves corners from the figure's resting pose to the game's."""
    at = dict(zip(labels, spots)); s = bone['LeftEye'][1] / at['Bip01_LEye'][1]; P = rows[:, :3].astype(float); eye, arm, hip = at['Bip01_LEye'], at['Bip01_L_UpperArm'], at['Bip01_L_Thigh']
    high, to = [hip[1] - .5, hip[1], arm[1], eye[1], eye[1] + .5], [bone['LeftUpLeg'][1] - .5 * s, bone['LeftUpLeg'][1], bone['LeftArm'][1], bone['LeftEye'][1], bone['LeftEye'][1] + .5 * s]; lean = np.array([bone['LeftUpLeg'][2] - hip[2] * s + .012, bone['LeftArm'][2] - arm[2] * s, bone['LeftEye'][2] - eye[2] * s])
    trunk = lambda p: np.stack([p[:, 0] * np.interp(p[:, 1], [1.2, arm[1], eye[1]], [s, bone['LeftArm'][0] / arm[0], s]), np.interp(p[:, 1], high, to), p[:, 2] * s + np.interp(p[:, 1], [hip[1], arm[1], eye[1]], lean)], 1)
    out, body = np.zeros_like(P), trunk(P); J, W = rows[:, 8:12].astype(int), rows[:, 12:16].astype(float); W /= W.sum(1, keepdims=True)
    for i, label in enumerate(labels):
        w = (W * (J == i)).sum(1); q = w > 0
        if not q.any(): continue
        mine = NAMES.get(label, 'Head'); side = mine.startswith('Left') and 'L' or 'R'
        if mine.endswith(('Arm', 'Hand')) or 'Hand' in mine:
            full = 'Left' if side == 'L' else 'Right'; a = spots[i]; b = bone[mine]
            if mine.endswith('ForeArm'): a1, b1 = at[f'Bip01_{side}_Hand'], bone[full + 'Hand']
            elif mine.endswith('Arm'): a1, b1 = at[f'Bip01_{side}_Forearm'], bone[full + 'ForeArm']
            elif mine.endswith('Hand'): a1, b1 = at[f'Bip01_{side}_Finger2'], bone[full + 'HandMiddle1']
            else:
                k = int(mine[-1]); b1 = bone[mine[:-1] + str(k + 1)]; f = label.rstrip('0123456789') + label[len(label.rstrip('0123456789')):][0]; a1 = at[f + str(k)] if k < 3 else a + (a - at[f + '1']) * .9
            d = (P[q] - a) @ frame(a1 - a, [0, 0, 1]); d[:, 0] *= np.linalg.norm(b1 - b) / np.linalg.norm(a1 - a); d[:, 1:] *= s * (1.06 if 'Hand' in mine else 1); moved = d @ frame(b1 - b, [0, 0, 1]).T + b
        else: moved = body[q]
        out[q] += w[q, None] * moved
    return out, {mine: trunk(at[a][None])[0] for a, mine in (('Bip01_LEye', 'LeftEye'), ('Bip01_REye', 'RightEye'))}


def warp(u):
    """The face gets most of the head picture's width, the back of the hair less."""
    return u + .085 * np.sin(2 * np.pi * (u - .5)) * .9


UNWARP = (lambda u: (warp(u), u))(np.linspace(0, 1, 4001))


def picture(name, flip=False):
    a = np.asarray(Image.open(SRC / name).convert('RGB')).astype(float).copy()
    if flip: a[..., 1] = 255 - a[..., 1]
    return a


def cut(a, spot, head=False):
    (x, y, w, h), (u0, v0, u1, v1) = spot; S = a.shape[0]
    if head: across = np.interp((np.arange(S) + .5) / S, *UNWARP) * S - .5; lo = np.clip(across.astype(int), 0, S - 2); f = np.clip(across - lo, 0, 1)[None, :, None]; a = a[:, lo] * (1 - f) + a[:, lo + 1] * f
    img = Image.fromarray(a.clip(0, 255).astype('u1')).crop((round(u0 * S), round(v0 * S), round(u1 * S), round(v1 * S))).resize((w, h), Image.LANCZOS); return (slice(y, y + h), slice(x, x + w)), np.asarray(img).astype(float)


def place(uv, spot, head=False):
    (x, y, w, h), (u0, v0, u1, v1) = spot; uv = uv.astype(float).copy()
    if head: uv[:, 0] = warp(uv[:, 0])
    return (np.clip((uv - [u0, v0]) / [u1 - u0, v1 - v0], .002, .998) * [w, h] + [x, y]) / 2048


def relief_height(n):
    """The surface whose slopes a normal map holds."""
    z = np.maximum(n[..., 2] - 128, 30); gx, gy = -(n[..., 0] - 128) / z, (n[..., 1] - 128) / z; h, w = gx.shape; fx, fy = np.meshgrid(np.fft.fftfreq(w) * 2j * np.pi, np.fft.fftfreq(h) * 2j * np.pi); d = np.abs(fx) ** 2 + np.abs(fy) ** 2; d[0, 0] = 1
    return np.real(np.fft.ifft2((np.conj(fx) * np.fft.fft2(gx) + np.conj(fy) * np.fft.fft2(gy)) / d))


def plain(n):
    """Takes the edges of the shirt's printed stripes out of its slopes: whatever runs straight down the cloth for a long way."""
    h = len(n); out = n.copy()
    for a, b in ((0, int(.44 * h)), (int(.54 * h), h)):
        part = n[a:b] - 128; run = blur(part[..., 0], (70, .6)); run -= blur(run, (1, 9)); out[a:b, :, 0] -= run
    return out


def skin_tone(a, face, goal, hair, head):
    """Warms pale skin to the wanted brown. Hair, brows and beard go black instead."""
    light = a @ [.3, .59, .11]; empty = a.sum(2) < 12; mean = a[face].reshape(-1, 3).mean(0); out = a * np.array(goal) / mean
    if head:
        S = a.shape[0]; dark = step(122, 72, blur(light, 1.2))[..., None]; grey = light[..., None] * np.array([1, .93, .87]); out = out * (1 - dark) + grey * hair * dark
        y, x = np.mgrid[:S, :S] / S; r = np.hypot(x - .2636, y - .9314); eye = (step(.1, .07, r))[..., None]; iris = step(.0195, .016, r)[..., None]; out = out * (1 - eye) + (a * [.93, .89, .86] * (1 - iris) + a * [.62, .40, .25] * iris) * eye
    out[empty] = goal; return (out, dark[..., 0] * (np.mgrid[:len(a), :len(a)][0] < .55 * len(a))) if head else out       # also where the hair is


def outfit(name):
    info = json.loads((OUT / f'{name}.json').read_text())
    if info.get('fitted'): return print(name, 'is already fitted')
    who, maps, goal, number, hair = WHO[name]; raw = (OUT / f'{name}.bin').read_bytes(); n, W = info['points'], info['stride']; old = np.frombuffer(raw, ROW, n); full = np.frombuffer(raw, '<u2', info['indices'], n * W).reshape(-1, 3); less = np.frombuffer(raw, '<u2', info['lean'], n * W + info['indices'] * 2).reshape(-1, 3)
    ids = {j['name']: i for i, j in enumerate(info['joints'])}; rest = [np.linalg.inv(np.array(info['inverse'][i * 16:i * 16 + 16]).reshape(4, 4).T) for i in range(len(ids))]; bone = {k: rest[i][:3, 3] for k, i in ids.items()}
    colour = (old['c'][:, 0].astype(int) << 16) | (old['c'][:, 1].astype(int) << 8) | old['c'][:, 2]; kind = old['c'][:, 3]; legs = (kind == 0) & (colour == LEGS[name]); stay = legs | (kind == 4) | (kind == 0) & (colour == 0xffffff); renumber = np.cumsum(stay) - 1
    parts, index, lean, base = [old[stay].copy()], [renumber[full[stay[full].all(1)]]], [renumber[less[stay[less].all(1)]]], int(stay.sum())

    def add(rows, labels, P, uv, kind, tint):
        """Corners in one place share a normal; only corners that agree in everything are joined."""
        T = P.reshape(-1, 3, 3); face = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); _, same = np.unique(np.round(rows[:, :3] * 1e4).astype(int), axis=0, return_inverse=True); same = same.ravel(); N = np.zeros((same.max() + 1, 3))
        for c in range(3): np.add.at(N, same[c::3], face)
        N = N[same]; N /= np.linalg.norm(N, axis=1)[:, None] + 1e-12; r = np.zeros(len(P), ROW); r['p'], r['uv'] = np.round(P, 5), np.round(uv, 5); r['n'][:, :3] = np.round(N * 127); r['c'][:, :3] = np.stack([tint >> 16, tint >> 8 & 255, tint & 255], 1); r['c'][:, 3] = kind
        r['j'] = np.array([ids[NAMES.get(k, 'Head')] for k in labels])[rows[:, 8:12].astype(int)]; w = np.round(rows[:, 12:16] / rows[:, 12:16].sum(1, keepdims=True) * 255).astype(int); w[np.arange(len(w)), w.argmax(1)] += 255 - w.sum(1); r['w'] = w; r['j'][w == 0] = 0
        return r

    def join(r):
        nonlocal base
        u, inv = np.unique(r, return_inverse=True); t = inv.ravel().reshape(-1, 3); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])] + base; parts.append(u); index.append(t); lean.append(t); base += len(u)

    # Head, neck and eyes.
    rows, labels, spots = figure(who); P, eyes = fit(rows, labels, spots, bone); tri = lambda ok: np.repeat(ok.reshape(-1, 3).all(1), 3); any_ = lambda ok: np.repeat(ok.reshape(-1, 3).any(1), 3)
    q = tri(rows[:, 16] == 1) & any_(rows[:, 1] > 1.44); eye = np.isin(rows[:, 8].astype(int), [labels.index('Bip01_LEye'), labels.index('Bip01_REye')]) & (rows[:, 12] > .9); white = np.full(len(rows), 0xffffff)
    P -= np.array([1, 0, 1]) * (P - [0, 0, bone['Neck'][2]]) * (.16 * step(1.515, 1.46, rows[:, 1]) * (rows[:, 16] == 1))[:, None]       # the foot of the neck goes inside the collar
    if name == 'umpire': c = np.array([0, bone['LeftEye'][1] + .03, bone['LeftEye'][2] - .075]); P += (c - P) * (.2 * step(0, .035, P[:, 1] - c[1]) * (rows[:, 16] == 1))[:, None]       # room for the hat
    join(add(rows[q], labels, P[q], place(rows[q, 6:8], HEAD, True), np.where(tri(eye), 3, 1)[q], white[q]))
    # Arms and hands, from the same man.
    for spot, u in zip(ARMS, (rows[:, 6] < .31, rows[:, 6] > .69)): q = tri((rows[:, 16] == 0) & u & (rows[:, 7] > .58) & (rows[:, 1] > .8)); join(add(rows[q], labels, P[q], place(rows[q, 6:8], spot), 1, white[q]))
    # The shirt, always from the third one: it hangs outside the trousers.
    rows, labels, spots = figure(3); P, _ = fit(rows, labels, spots, bone); q = tri((rows[:, 16] == 0) & (rows[:, 1] > .7) & (rows[:, 6] > .262) & (rows[:, 6] < .738) & (rows[:, 7] < .93)); rows, P = rows[q], P[q]
    hem = P[:, 1].min(); k = step(hem + .24, hem + .05, P[:, 1]); body = old['p'][legs].astype(float); mid = np.array([0, bone['Hips'][2] + .006]); flat = P[:, [0, 2]] - mid; l, a = np.linalg.norm(flat, axis=1), np.arctan2(flat[:, 0], flat[:, 1]); far = body[:, [0, 2]] - mid; rb, ab = np.linalg.norm(far, axis=1), np.arctan2(far[:, 0], far[:, 1]); turns = np.linspace(-np.pi, np.pi, 49)[:-1]; spot_, back = np.unique(np.round(P, 4), axis=0, return_inverse=True); back = back.ravel(); first = np.unique(back, return_index=True)[1]; grow = np.zeros(len(first))
    for i, v in enumerate(first):
        if P[v, 1] > hem + .3: continue
        near = (abs(np.angle(np.exp(1j * (ab - turns[:, None])))) < .3) & (abs(body[:, 1] - P[v, 1]) < .05); most = np.where(near, rb, 0).max(1); soft = np.exp(-.5 * (np.angle(np.exp(1j * (turns - a[v]))) / .22) ** 2); grow[i] = max(0, (most * soft).sum() / soft.sum() + .016 - l[v])
    l2 = l + grow[back]; P[:, 0], P[:, 2] = mid[0] + np.sin(a) * l2, mid[1] + np.cos(a) * l2
    r = add(rows, labels, P, place(rows[:, 6:8], TOP), 0, np.full(len(rows), SHIRT[name]))
    JT, WT = old['j'][legs], old['w'][legs] / 255.; mixed = {}       # its lower edge moves with the trousers under it, so the two don't cross
    for i, v in enumerate(first):
        if k[v] <= 0: continue
        gap = np.linalg.norm(body - P[v], axis=1); near = gap.argsort()[:48]; share = 1 / (gap[near] + .03); share /= share.sum(); m = np.zeros(len(ids)); np.add.at(m, r['j'][v], r['w'][v] / 255. * (1 - k[v])); np.add.at(m, JT[near], WT[near] * share[:, None] * k[v]); best = np.argsort(-m)[:4]; w = np.round(m[best] / m[best].sum() * 255).astype(int); w[0] += 255 - w.sum(); mixed[i] = best, w
    for v, i in enumerate(back):
        if i in mixed: r['j'][v], r['w'][v] = mixed[i]
    join(r)

    # Pictures.
    size = {k: Image.open(OUT / f'{name}-{k}.jpg').size[0] for k in ('skin', 'relief')}; S, R = (np.asarray(Image.open(OUT / f'{name}-{k}.jpg').convert('RGB').resize((2048, 2048), Image.LANCZOS)).astype(float).copy() for k in ('skin', 'relief')); S[:1412, :1628] = S[1412:1772, 784:1628] = S[1772:, 784:1184] = 255; R[:1412, :1628] = R[1412:1772, 784:1628] = R[1772:, 784:1184] = (128, 128, 255)
    head, body_ = picture(f'{maps}_head_color.tga'), picture(f'{maps}_body_color.tga'); z = len(head); px, fur = skin_tone(head, (slice(int(.4 * z), int(.62 * z)), slice(int(.38 * z), int(.62 * z))), goal, hair, True); at, px = cut(px, HEAD, True); S[at] = px; fur = cut(np.repeat(blur(fur, 3)[..., None] * 255, 3, 2), HEAD, True)[1][..., 0]
    for spot, left in zip(ARMS, (True, False)): (x0, v0, x1, v1) = spot[1]; at, px = cut(skin_tone(body_, (slice(int(.68 * z), int(.85 * z)), slice(int((.06 if left else .76) * z), int((.24 if left else .94) * z))), np.array(goal) * .97, hair, False), spot); S[at] = px
    bumps = lambda a: np.dstack([a[..., :2], np.full(a.shape[:2], 255.)]); at, px = cut(picture(f'{maps}_head_normal.tga', maps == 'm021'), HEAD, True); R[at] = np.dstack([128 + (px[..., :2] - 128) * (1 - .55 * fur[..., None] / 255), 255 - fur]); arms = picture(f'{maps}_body_normal.tga')
    for spot in ARMS: at, px = cut(arms, spot); R[at] = bumps(px)
    at, px = cut(picture('m300_body_normal.tga'), TOP); px[..., :2] = plain(px[..., :2]); R[at] = bumps(px); rise = relief_height(px); crease = rise - blur(rise, 22); crease /= crease.std(); cloth = 218 + 17 * np.clip(crease, -2.6, 1.8); was = cut(picture('m300_body_color.tga'), TOP)[1]; y, x = np.mgrid[:1124, :600]; band = (was[..., 0] > 120) & (was[..., 1] < .55 * was[..., 0]) & (np.hypot((x / 600 - .5) * .47 / .05, (y / 1124 * .915 + .01 - .473) / .045) < 1); S[at] = np.clip(cloth * (1 - .34 * blur(band.astype(float), .8)), 0, 255)[..., None]       # the ribbed collar keeps its own, darker tone
    if number:       # printed on the back, which lies upside down in the picture
        font = ImageFont.truetype(str(next((OUT.parents[1] / 'node_modules/@expo-google-fonts/barlow-condensed').rglob('*700Bold.ttf'))), 250); ink = Image.new('L', (600, 1124), 0); tile = Image.new('L', (420, 300), 0); ImageDraw.Draw(tile).text((210, 150), number, fill=255, font=font, anchor='mm'); ink.paste(tile.rotate(180), (90, 190)); R[at][..., 2] = 255 - 100 * (np.asarray(ink) / 255.)
    for k, px in (('skin', S), ('relief', R)): Image.fromarray(px.clip(0, 255).astype('u1')).resize((size[k],) * 2, Image.LANCZOS).save(OUT / f'{name}-{k}.jpg', quality=90 if k == 'skin' else 92, subsampling=0)

    # The eye bones sit in the middle of the new eyes.
    for side, p in eyes.items(): i = ids[side]; up = rest[info['joints'][i]['parent']]; info['joints'][i]['t'] = np.round(np.linalg.inv(up) @ np.append(p, 1), 5)[:3].tolist(); rest[i][:3, 3] = p; info['inverse'][i * 16:i * 16 + 16] = np.round(np.linalg.inv(rest[i]).T.ravel(), 6).tolist()
    rows, full, less = np.concatenate(parts), np.concatenate(index).ravel(), np.concatenate(lean).ravel(); assert len(rows) < 65536; blob = rows.tobytes() + full.astype('<u2').tobytes() + less.astype('<u2').tobytes(); blob += b'\0' * (-len(blob) % 4); was = min(t[3] for c in info['clips'] for t in c['tracks'])
    for c in info['clips']:
        for t in c['tracks']: t[3] += len(blob) - was
    info.update(points=len(rows), indices=len(full), lean=len(less), fitted=True); (OUT / f'{name}.bin').write_bytes(blob + raw[was:]); (OUT / f'{name}.json').write_text(json.dumps(info, separators=(',', ':'))); print(name, len(rows), 'points', len(full) // 3, 'triangles', len(less) // 3, 'lean; hem', round(hem, 2), 'pushed out by up to', round(grow.max(), 3))


if __name__ == '__main__':
    for who in sys.argv[2:] or WHO: outfit(who)
