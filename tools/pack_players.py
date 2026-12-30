"""Turn the generated player GLBs into one small mesh and one picture each.   python tools/pack_players.py <folder with the .glb files>

tools/players/recipe.html holds the settings the players were generated from (ara3d, CC0 MakeHuman data).
"""
import io, json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image

SRC, OUT = Path(sys.argv[1]), Path(__file__).resolve().parents[1] / 'assets/players'
DROP = ('Teeth', 'Tongue', 'Skin details', 'Eyelashes', 'laces')
SPOT = {'Skin': (0, 0, 1024), 'Hair': (1024, 0, 512), 'Hat': (1536, 0, 512), 'Eyes': (1024, 512, 256), 'Eyebrows': (1280, 512, 256)}
TINT = {'batter': (.80, .72, .66), 'bowler': (.70, .61, .54), 'umpire': (.84, .76, .70)}       # skin, warmed towards brown
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)


def pack(name):
    raw = (SRC / f'{name}.glb').read_bytes()
    n = struct.unpack('<I', raw[12:16])[0]
    g, data = json.loads(raw[20:20 + n]), raw[28 + n:]

    def read(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
        kind = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
        wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        assert not v.get('byteStride')
        out = np.frombuffer(data, kind, a['count'] * wide, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, wide)
        return out / np.iinfo(out.dtype).max if a.get('normalized') else out

    def picture(m):
        t = m['pbrMetallicRoughness'].get('baseColorTexture')
        if not t:
            return None
        v = g['bufferViews'][g['images'][g['textures'][t['index']]['source']]['bufferView']]
        return Image.open(io.BytesIO(data[v.get('byteOffset', 0):][:v['byteLength']])).convert('RGBA')

    atlas = Image.new('RGBA', (2048, 1024), (255, 255, 255, 255))
    prims, mats = g['meshes'][0]['primitives'], g['materials']
    extra = next((picture(mats[p['material']]) for p in prims if mats[p['material']]['name'] == 'Skin details'), None)
    parts, index, base = [], [], 0
    for p in prims:
        m = mats[p['material']]; label = m['name']
        if any(d in label for d in DROP):
            continue
        faces = read(p['indices']).ravel(); used, faces = np.unique(faces, return_inverse=True)
        a = {k: read(v)[used] for k, v in p['attributes'].items()}
        color, uv, img = np.array(m['pbrMetallicRoughness'].get('baseColorFactor', [1, 1, 1, 1]))[:3], a['TEXCOORD_0'].astype(float), picture(m)
        if label in SPOT:
            x, y, size = SPOT[label]
            if label == 'Skin':
                if extra:
                    img = Image.alpha_composite(img, extra.resize(img.size))
                img = Image.fromarray((np.asarray(img) * [*TINT[name], 1]).astype('u1'))
                color = np.ones(3)
            if label in ('Eyes', 'Skin'):
                img.putalpha(255)
            if label == 'Hat':
                img = Image.fromarray(np.clip(np.asarray(img)[..., :3].mean(2, keepdims=True) * 1.2 + 110, 0, 245).astype('u1').repeat(4, 2)); img.putalpha(255); color = np.ones(3)
            if label == 'Eyebrows':
                color = np.ones(3)
            atlas.paste(img.resize((size, size), Image.LANCZOS), (x, y))
            uv = (uv * (size - 2) + 1 + [x, y]) / [2048, 1024]
        else:
            if img is not None:
                color = color * (np.asarray(img)[..., :3].reshape(-1, 3).mean(0) / 255) ** 2.2
            if 'Suit trousers creases' in label:
                color = color * .8
            uv = np.full_like(uv, 0) + [1900 / 2048, 900 / 1024]          # a white corner of the picture
        k = len(used)
        rows = np.zeros(k, dtype=[('p', '<f4', 3), ('uv', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4), ('j', 'u1', 4), ('w', 'u1', 4)])
        rows['p'], rows['uv'], rows['j'] = a['POSITION'], uv, a['JOINTS_0']
        rows['n'][:, :3] = np.round(a['NORMAL'] * 127)
        rows['c'][:, :3], rows['c'][:, 3] = np.round(srgb(color) * 255), 255
        w = np.round(a['WEIGHTS_0'] / a['WEIGHTS_0'].sum(1, keepdims=True) * 255).astype(int); w[np.arange(k), w.argmax(1)] += 255 - w.sum(1)
        rows['w'] = w
        parts.append(rows); index.append(faces + base); base += k
    skin = g['skins'][0]; order = {j: i for i, j in enumerate(skin['joints'])}
    parent = {c: i for i, o in enumerate(g['nodes']) for c in o.get('children', [])}
    for i, o in enumerate(g['nodes']):
        if i not in order:
            assert not any(k in o for k in ('rotation', 'scale', 'translation')), o
    joints = [dict(name=g['nodes'][j]['name'], parent=order.get(parent.get(j), -1), t=np.round(g['nodes'][j].get('translation', [0, 0, 0]), 5).tolist(), r=np.round(g['nodes'][j].get('rotation', [0, 0, 0, 1]), 5).tolist()) for j in skin['joints']]
    faces = np.concatenate(index).astype('<u2'); assert base < 65536
    blob = [np.concatenate(parts).tobytes(), faces.tobytes()]
    if len(blob[1]) % 4:
        blob.append(b'\0\0')
    clips, at = [], sum(map(len, blob))
    for c in g.get('animations', []):
        tracks = []
        for ch in c['channels']:
            node, path = ch['target']['node'], ch['target']['path']; s = c['samplers'][ch['sampler']]
            if path == 'scale' or path == 'translation' and g['nodes'][node]['name'] != 'Hips':
                continue
            values, times = read(s['output']).astype('<f4'), read(s['input']).astype('<f4').ravel()
            if np.ptp(values, axis=0).max() < 1e-4:
                values, times = values[:1], times[:1]
            tracks.append([g['nodes'][node]['name'], path, len(times), at]); chunk = times.tobytes() + values.tobytes()
            blob.append(chunk); at += len(chunk)
        clips.append(dict(name=c['name'].lower(), tracks=tracks))
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f'{name}.bin').write_bytes(b''.join(blob))
    (OUT / f'{name}.json').write_text(json.dumps(dict(stride=36, points=base, indices=len(faces), joints=joints, inverse=np.round(read(skin['inverseBindMatrices']), 6).ravel().tolist(), clips=clips), separators=(',', ':')))
    atlas.quantize(256, method=Image.FASTOCTREE).save(OUT / f'{name}-skin.png', optimize=True)
    print(name, base, 'points', len(faces) // 3, 'triangles', (OUT / f'{name}.bin').stat().st_size, (OUT / f'{name}-skin.png').stat().st_size)


for who in ('batter', 'bowler', 'umpire'):
    pack(who)
