"""Cut the basketball court and what stands around it out of the Campus Passport model.

    python tools/export_court.py ../repo      (after `python build.py model` there)

The app works in metres. The batter's stumps are at the origin and the bowler is at -z, 20.12 m away.
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

REPO, OUT = Path(sys.argv[1]).resolve(), Path(__file__).resolve().parents[1] / 'assets/court'
sys.path.insert(0, str(REPO / 'src'))
from walk import materials as M

UNIT = .16                              # metres in one plan unit, the model's own estimate
STUMPS, TURN = (361, 384), np.pi / 2          # just in front of the hoop beside the badminton court, hitting down the length of the court
FLOOR = 1.42                            # the matting lies on top of the painted lines
SKIP = ('Car parking', 'Context', 'Main circulation', 'Street edge', 'Campus grounds')
TEXTURES = {M.PLASTER: 'plaster', M.BRICK: 'brick', M.ASPHALT: 'tarmac', M.CONCRETE: 'concrete', M.GRASS: 'grass', M.SLATE: 'slate', M.STONE: 'stone', M.GLASS: 'glass'}
KINDS = ['plain', 'plaster', 'brick', 'tarmac', 'concrete', 'grass', 'slate', 'stone', 'glass']


def place(p):
    x, y, z = p[..., 0] - STUMPS[0], p[..., 1] - FLOOR, p[..., 2] - STUMPS[1]
    c, s = np.cos(TURN), np.sin(TURN)
    return np.stack([z * c - x * s, y, -(x * c + z * s)], -1) * UNIT


def main():
    d = np.load(REPO / 'build/model/display.npz')
    groups = json.loads((REPO / 'build/model/groups.json').read_text(encoding='utf-8'))
    v, f, col = d['vertices'] * 665. + [759, 0, 512], d['faces'], d['colors']
    code = M.assign(d['vertices'], f, col, d['kind'], groups, d['smooth'])[:, 0]
    t = v[f]
    lo, hi = t.min(1), t.max(1)
    keep = (hi[:, 0] > 60) & (lo[:, 0] < 640) & (hi[:, 2] > 225) & (lo[:, 2] < 760)
    cursor = 0
    for name, _, _, size in groups:
        part = slice(cursor, cursor + size)
        if name.startswith(SKIP):
            keep[part] = False
        cursor += size
    f, t = f[keep], t[keep]
    units = {k: p['units'] for k, p in json.loads((REPO / 'assets/textures/textures.json').read_text())['patches'].items()}
    kind = np.array([KINDS.index(TEXTURES.get(k, 'plain')) for k in code[f[:, 0]]])
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    axis = abs(n).argmax(1)
    p = place(t)
    normal = place(t[:, 1]) * 0 + np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    normal /= np.linalg.norm(normal, axis=1)[:, None] + 1e-12
    ok = np.linalg.norm(n, axis=1) > 1e-6
    out, parts, start = [], [], 0
    behind = p[..., 2].min(1) > .9                         # the hoop, fence and wall behind the batter, hidden while the camera is beyond it
    for i, name in enumerate(KINDS):
        for back in (False, True):
            part = np.flatnonzero(ok & (kind == i) & (behind == back))
            if not len(part):
                continue
            w, h = units.get(name, (10, 10))
            # Lay each picture flat on its own surface.
            uv = np.where((axis[part] == 1)[:, None, None], t[part][:, :, [0, 2]], np.where((axis[part] == 0)[:, None, None], t[part][:, :, [2, 1]], t[part][:, :, [0, 1]])) / [w, h]
            uv -= np.floor(uv.min(1))[:, None]                  # small numbers keep their precision
            rows = np.zeros(len(part) * 3, dtype=[('p', '<f4', 3), ('uv', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4)])
            rows['p'], rows['uv'] = p[part].reshape(-1, 3), uv.reshape(-1, 2)
            rows['n'][:, :3] = np.repeat(np.round(normal[part] * 127), 3, 0)
            rows['c'][:, :3], rows['c'][:, 3] = col[f[part]].reshape(-1, 3)[:, :3], 255
            out.append(rows.tobytes())
            parts.append(dict(kind=name, back=back, start=start, count=len(rows)))
            start += len(rows)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'court.bin').write_bytes(b''.join(out))
    # Each picture only varies the colour stored in the model, so it is saved relative to its own average. The app doubles it.
    for name, q in json.loads((REPO / 'assets/textures/textures.json').read_text())['patches'].items():
        if name in {k['kind'] for k in parts}:
            tex = (np.asarray(Image.open(REPO / f'assets/textures/{name}.jpg').convert('RGB').resize((512, 512))) / 255.) ** 2.2
            Image.fromarray((np.clip(tex / tex.mean((0, 1)) * .5, 0, 1) ** (1 / 2.2) * 255).astype('u1')).save(OUT / f'{name}.jpg', quality=86)
    # Solid shapes the ball can hit: the tall fences, the boundary wall line and the buildings.
    flat = lambda q: [round(float(a), 3) for a in place(np.array([q[0], FLOOR, q[1]], float))[[0, 2]]]
    wall = lambda x: 326 + (321 - x) * 29 / 148 + 2.3
    lines = [[(284, 408), (306, 408), (306, 538)], [(179, wall(179)), (299.6, wall(299.6)), (318, 346), (345, 350.6), (411, 350.6)]]
    walls = [dict(a=flat(a), b=flat(b), top=4.4, bounce=.25) for line in lines for a, b in zip(line, line[1:])]
    world = json.loads((REPO / 'build/walk/world.json').read_text(encoding='utf-8'))
    for x, z, w, h, c, s in world['sites']:
        if 60 < x < 640 and 225 < z < 760:
            q = [(x + i * w * c - j * h * s, z + i * w * s + j * h * c) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            walls += [dict(a=flat(q[k]), b=flat(q[(k + 1) % 4]), top=8.5, bounce=.5) for k in range(4)]
    # Both hoops: a backboard the ball can hit or pass under, and a post.
    lift = lambda y: round((y - FLOOR) * UNIT, 3)
    for z, s in ((367, 1), (525, -1)):
        walls += [dict(a=flat((355.5, z + 6 * s)), b=flat((366.5, z + 6 * s)), bottom=lift(19), top=lift(25.85), bounce=.6),
                  dict(a=flat((360.2, z - 4 * s)), b=flat((361.8, z - 4 * s)), top=lift(21), bounce=.5)]
    steps = [dict(z=flat((361, z))[1], y=lift(y)) for z, y in ((530, .93), (536.5, 0))]
    (OUT / 'court.json').write_text(json.dumps(dict(stride=28, parts=parts, walls=walls, steps=steps)))
    print(start // 3, 'triangles', sum(map(len, out)), 'bytes', parts, len(walls), 'walls')


if __name__ == '__main__':
    main()
