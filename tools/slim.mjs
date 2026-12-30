// Lighter players for phones: node tools/slim.mjs <folder with meshoptimizer> [share of triangles to keep]
// Runs after pack_players.py. Only the triangle list shrinks and unused points go, so skinning and clips stay as they were.
import {readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {MeshoptSimplifier: S} = await import(pathToFileURL(process.argv[2] + '/node_modules/meshoptimizer/index.js')); await S.ready;
const keep = Number(process.argv[3] || .3), at = new URL('../assets/players/', import.meta.url);
for (const who of ['batter', 'bowler', 'umpire']) {
  const info = JSON.parse(readFileSync(new URL(who + '.json', at))), raw = readFileSync(new URL(who + '.bin', at)), W = info.stride, n = info.points;
  const f = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + n * W)), pos = new Float32Array(n * 3), attr = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = f[i * W / 4 + k]; attr[i * 5 + k] = raw.readInt8(i * W + 20 + k) / 127; } attr[i * 5 + 3] = f[i * W / 4 + 3]; attr[i * 5 + 4] = f[i * W / 4 + 4]; }
  const index = new Uint32Array(new Uint16Array(raw.buffer.slice(raw.byteOffset + n * W, raw.byteOffset + n * W + info.indices * 2)));
  const [out, error] = S.simplifyWithAttributes(index, pos, 3, attr, 5, [.35, .35, .35, 1, 1], null, Math.floor(index.length * keep / 3) * 3, .02);
  const map = new Map(), rows = []; const idx = new Uint16Array(out.length); out.forEach((v, i) => { if (!map.has(v)) { map.set(v, map.size); rows.push(raw.subarray(v * W, v * W + W)); } idx[i] = map.get(v); });
  const head = Buffer.concat([...rows, Buffer.from(idx.buffer), Buffer.alloc(out.length % 2 * 2)]), from = n * W + Math.ceil(info.indices / 2) * 4, shift = head.length - from;
  info.points = map.size; info.indices = out.length; for (const c of info.clips) for (const t of c.tracks) t[3] += shift;
  writeFileSync(new URL(who + '.bin', at), Buffer.concat([head, raw.subarray(from)])); writeFileSync(new URL(who + '.json', at), JSON.stringify(info));
  console.log(who, index.length / 3, '->', out.length / 3, 'triangles', n, '->', map.size, 'points, error', error.toFixed(4));
}
