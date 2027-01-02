// A skinned body whose bones live in flat arrays. Phones run JavaScript slowly, so nothing here makes new objects per frame.
import * as THREE from 'three';
import {lit} from './scene.js';

// Short-lived vectors and quaternions come from a ring. Keep a value past the current call only by copying it.
const pool = Array.from({length: 4096}, () => [0, 0, 0, 0]); let next = 0;
const tmp = () => pool[next = next + 1 & 4095];
export const V = (x = 0, y = 0, z = 0) => { const t = tmp(); t[0] = x; t[1] = y; t[2] = z; return t; };
export const Q = (x = 0, y = 0, z = 0, w = 1) => { const t = tmp(); t[0] = x; t[1] = y; t[2] = z; t[3] = w; return t; };
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
export const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const plus = (a, b, k = 1) => V(a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k);
export const mix = (a, b, k) => V(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));
export const cross = (a, b) => V(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const far = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
export const unit = a => { const l = Math.sqrt(dot(a, a)) || 1; return V(a[0] / l, a[1] / l, a[2] / l); };
export const mul = (a, b) => Q(a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]);
export const back = q => Q(-q[0], -q[1], -q[2], q[3]);
export const spin = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return V(v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a); };
export const about = (x, y, z, angle) => { const s = Math.sin(angle / 2); return Q(x * s, y * s, z * s, Math.cos(angle / 2)); };
export const euler = (yaw = 0, pitch = 0, roll = 0) => mul(mul(about(0, 1, 0, yaw), about(1, 0, 0, pitch)), about(0, 0, 1, roll));
export const blend = (a, b, k) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -k : k, j = 1 - k, x = a[0] * j + b[0] * s, y = a[1] * j + b[1] * s, z = a[2] * j + b[2] * s, w = a[3] * j + b[3] * s, l = Math.sqrt(x * x + y * y + z * z + w * w) || 1; return Q(x / l, y / l, z / l, w / l); };
// The rotation whose axes are x, y, z.
export function axes(x, y, z) {
  const t = x[0] + y[1] + z[2]; let s;
  if (t > 0) { s = .5 / Math.sqrt(t + 1); return Q((y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, .25 / s); }
  if (x[0] > y[1] && x[0] > z[2]) { s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); return Q(.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s); }
  if (y[1] > z[2]) { s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); return Q((y[0] + x[1]) / s, .25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s); }
  s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); return Q((z[0] + x[2]) / s, (z[1] + y[2]) / s, .25 * s, (x[1] - y[0]) / s);
}
const basis = (dir, pole) => { const x = unit(dir), z = unit(cross(x, pole)); return axes(x, cross(z, x), z); };
// Values at given times, joined smoothly. keys: [[time, number or [x, y, z]], ...]
export function track(keys, t) {
  const last = keys.length - 1; if (t <= keys[0][0]) return keys[0][1]; if (t >= keys[last][0]) return keys[last][1];
  let i = 1; while (t >= keys[i][0]) i++;
  const [t1, a] = keys[i - 1], [t2, b] = keys[i], h = t2 - t1, u = (t - t1) / h, p = keys[i - 2], n = keys[i + 1], u2 = u * u, u3 = u2 * u, h1 = 2 * u3 - 3 * u2 + 1, h2 = u3 - 2 * u2 + u, h3 = 3 * u2 - 2 * u3, h4 = u3 - u2;
  const k1 = p ? h / (t2 - p[0]) : 0, k2 = n ? h / (n[0] - t1) : 0;
  if (typeof a === 'number') return h1 * a + h2 * (p ? (b - p[1]) * k1 : 0) + h3 * b + h4 * (n ? (n[1] - a) * k2 : 0);
  const o = V(); for (let k = 0; k < 3; k++) o[k] = h1 * a[k] + h2 * (p ? (b[k] - p[1][k]) * k1 : 0) + h3 * b[k] + h4 * (n ? (n[1][k] - a[k]) * k2 : 0); return o;
}

export const PLAIN = [1700 / 2048, 1790 / 2048];       // the empty spot in every body's picture
const FPS = 30, X = [1, 0, 0], NX = [-1, 0, 0], DOWN = [0, -1, 0], BALL = .115, HEEL = -.045, AHEAD = [0, 0, 1], BEHIND = [0, 0, -1];
export const PACE = {walk: 1.72, run: 3.12, lag: .15};       // metres in one cycle of each clip, two steps, and how much later the same foot lands in the running one
const SIDES = [['Left', 1], ['Right', -1]], FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'], BEND = [1.25, 1.45, .8];
export class Rig {
  // parts: extra hard pieces such as pads, [{bone, geometry, color}], already placed on the resting body. A geometry's tint, if it has one, darkens its creases.
  constructor(info, buffer, maps, {dress, quality = {}, like} = {}) {       // like: another rig to share clothes and shape with, so a side in the field costs one body
    this.quality = quality;
    const n = this.n = info.joints.length; this.id = {}; this.parent = info.joints.map(j => j.parent); info.joints.forEach((j, i) => { this.id[j.name] = i; });
    this.rq = new Float64Array(n * 4); this.rp = new Float64Array(n * 3); info.joints.forEach((j, i) => { this.rq.set(j.r, i * 4); this.rp.set(j.t, i * 3); });
    this.lq = this.rq.slice(); this.lp = this.rp.slice(); this.wq = this.rq.slice(); this.wp = this.rp.slice(); this.forward(); this.bq = this.wq.slice(); this.bp = this.wp.slice();       // b: the resting body in the world
    this.arm = [far(this.at('LeftArm'), this.at('LeftForeArm')), far(this.at('LeftForeArm'), this.at('LeftHand'))]; this.leg = [far(this.at('LeftUpLeg'), this.at('LeftLeg')), far(this.at('LeftLeg'), this.at('LeftFoot'))];
    this.hip = this.at('Hips')[1]; this.ankle = this.at('LeftFoot')[1];
    this.clips = like ? like.clips : {}; if (!like) for (const c of info.clips) this.clips[c.name] = this.resample(c.tracks, buffer);
    this.now = 0; this.phase = 0; this.last = {at: 0, p: [0, 0, 0], v: [0, 0, 0]}; this.beat = this.hip * 97 % 6 + (like ? 2 : 0); this.gaze = null; this.treads = {Left: {}, Right: {}};
    this.old = {q: this.lq.slice(), p: [0, 0, 0], v: [0, 0, 0], at: 0};
    this.mesh = like ? this.body(info, like.mesh.geometry, like.material) : this.skin(info, buffer, maps, dress?.(this));
  }
  // Clips at an even rate, so playing one is a lookup.
  resample(tracks, buffer) {
    const read = tracks.map(([bone, path, n, start]) => ({i: this.id[bone], path, times: new Float32Array(buffer, start, n), values: new Float32Array(buffer, start + n * 4, n * (path === 'rotation' ? 4 : 3))}));
    const length = Math.max(...read.map(r => r.times[r.times.length - 1])), frames = Math.max(1, Math.round(length * FPS)), turns = read.filter(r => r.path === 'rotation'), q = new Float32Array((frames + 1) * turns.length * 4), hips = new Float32Array((frames + 1) * 3).fill(0), move = read.find(r => r.path !== 'rotation');
    for (let f = 0; f <= frames; f++) for (const [k, r] of [...turns, move].entries()) {
      if (!r) continue; const t = f / frames * length; let i = 0; while (i < r.times.length - 2 && r.times[i + 1] <= t) i++;
      const j = Math.min(i + 1, r.times.length - 1), u = j > i ? clamp((t - r.times[i]) / (r.times[j] - r.times[i]), 0, 1) : 0;
      if (r === move) for (let c = 0; c < 3; c++) hips[f * 3 + c] = lerp(r.values[i * 3 + c], r.values[j * 3 + c], u);
      else q.set(blend(r.values.subarray(i * 4, i * 4 + 4), r.values.subarray(j * 4, j * 4 + 4), u), (f * turns.length + k) * 4);
    }
    if (!move) for (let f = 0; f <= frames; f++) hips.set(this.rp.subarray(0, 3), f * 3);
    return {length, frames, bones: turns.map(t => t.i), q, hips, tall: this.hip};
  }
  skin(info, buffer, [map, relief], parts = []) {
    const W = info.stride, bytes = new Uint8Array(buffer, 0, info.points * W), extra = parts.reduce((s, p) => s + p.geometry.attributes.position.count, 0), out = new Uint8Array((info.points + extra) * W); out.set(bytes);
    const full = this.quality.cloth, view = new DataView(out.buffer), index = [...new Uint16Array(buffer, info.points * W + (full ? 0 : info.indices * 2), full ? info.indices : info.lean)]; let at = info.points;       // phones on Low and Medium draw a list with half the triangles over the same corners
    // Upper arms are drawn in a little under the sleeves, or a raised elbow pushes them through the cloth.
    for (const [side] of SIDES) { const i = this.id[side + 'Arm'], a = this.restAt(side + 'Arm'), b = this.restAt(side + 'ForeArm'), l = far(a, b); for (let v = 0; v < info.points; v++) { const o = v * W; if (out[o + 27] !== 1 || ![0, 1, 2, 3].some(k => out[o + 28 + k] === i && out[o + 32 + k] > 90)) continue; const p = V(view.getFloat32(o, true), view.getFloat32(o + 4, true), view.getFloat32(o + 8, true)), in_ = .012 * (1 - ease((dot(plus(p, a, -1), plus(b, a, -1)) / l / l - .35) / .3)); for (let k = 0; k < 3; k++) view.setFloat32(o + k * 4, p[k] - view.getInt8(o + 20 + k) / 127 * in_, true); } }
    // The spare byte of each colour says what the spot is: 0 cloth, 1 skin, 2 hair, 3 an eye, 4 a shoe. From 16 up it is gear, shinier the higher.
    for (const {bone, geometry, color, gloss = .3} of parts) {
      const p = geometry.attributes.position, m = geometry.attributes.normal, tint = geometry.attributes.tint, c = [color >> 16 & 255, color >> 8 & 255, color & 255];
      for (let i = 0; i < p.count; i++) {
        const o = (at + i) * W; view.setFloat32(o, p.getX(i), true); view.setFloat32(o + 4, p.getY(i), true); view.setFloat32(o + 8, p.getZ(i), true); view.setFloat32(o + 12, PLAIN[0], true); view.setFloat32(o + 16, PLAIN[1], true);
        view.setInt8(o + 20, m.getX(i) * 127); view.setInt8(o + 21, m.getY(i) * 127); view.setInt8(o + 22, m.getZ(i) * 127); const dim = tint ? tint.getX(i) : 1; out.set([c[0] * dim, c[1] * dim, c[2] * dim, 16 + gloss * 239], o + 24); out.set([this.id[bone], 0, 0, 0, 255, 0, 0, 0], o + 28);
      }
      for (let i = 0; i < (geometry.index ? geometry.index.count : p.count); i++) index.push(at + (geometry.index ? geometry.index.getX(i) : i)); at += p.count; geometry.dispose();
    }
    this.rows = out; this.view = view; this.body0 = info.points;       // corners before the gear
    this.stride = W; this.count = at;
    const g = new THREE.BufferGeometry(), floats = new THREE.InterleavedBuffer(new Float32Array(out.buffer), W / 4), small = new THREE.InterleavedBuffer(out, W), signed = new THREE.InterleavedBuffer(new Int8Array(out.buffer), W);
    const set = (name, data, n, offset, scaled) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(data, n, offset, scaled));
    set('position', floats, 3, 0); set('uv', floats, 2, 3); set('normal', signed, 3, 20, true); set('color', small, 3, 24, true); set('gloss', small, 1, 27, true); set('skinIndex', small, 4, 28, false); set('skinWeight', small, 4, 32, true); g.setIndex(new THREE.BufferAttribute(new Uint16Array(index), 1)); this.colours = small;
    const Kind = this.quality.relief ? THREE.MeshStandardMaterial : THREE.MeshLambertMaterial, material = this.material = lit(new Kind({map, vertexColors: true, side: THREE.DoubleSide, ...(this.quality.relief && {normalMap: relief, normalScale: new THREE.Vector2(1.15, -1.15)})}), {model: relief, soft: this.quality.soft, fine: this.quality.glow});
    return this.body(info, g, material);
  }
  body(info, g, material) {
    const mesh = new THREE.SkinnedMesh(g, material), skeleton = new THREE.Skeleton(info.joints.map(() => new THREE.Bone()), info.joints.map(() => new THREE.Matrix4())); skeleton.computeBoneTexture(); skeleton.update = () => {};
    mesh.bind(skeleton, new THREE.Matrix4()); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.out = skeleton.boneMatrices; this.texture = skeleton.boneTexture; return mesh;
  }
  // Repaints clothes. from: list of stored colours, to: the new one.
  paint(changes) {
    this.home ??= this.rows.slice(); const o = this.rows, h = this.home, W = this.stride;
    for (let i = 0; i < this.count; i++) { const a = i * W + 24, key = h[a] << 16 | h[a + 1] << 8 | h[a + 2], c = key === 0xffffff && h[a + 3] !== 1 ? undefined : changes[key]; if (c !== undefined) { o[a] = c >> 16; o[a + 1] = c >> 8 & 255; o[a + 2] = c & 255; } }
    this.colours.needsUpdate = true;
  }
  at(name) { const i = this.id[name] * 3; return V(this.wp[i], this.wp[i + 1], this.wp[i + 2]); }
  restAt(name) { const i = this.id[name] * 3; return V(this.bp[i], this.bp[i + 1], this.bp[i + 2]); }
  get(a, i) { return Q(a[i * 4], a[i * 4 + 1], a[i * 4 + 2], a[i * 4 + 3]); }
  put(a, i, q) { a[i * 4] = q[0]; a[i * 4 + 1] = q[1]; a[i * 4 + 2] = q[2]; a[i * 4 + 3] = q[3]; }
  carry(i) {       // where a bone sits, from its parent
    const p = this.parent[i], {lp, wp} = this, a = i * 3; if (p < 0) { wp[a] = lp[a]; wp[a + 1] = lp[a + 1]; wp[a + 2] = lp[a + 2]; return; }
    const v = spin(this.get(this.wq, p), V(lp[a], lp[a + 1], lp[a + 2])); wp[a] = wp[p * 3] + v[0]; wp[a + 1] = wp[p * 3 + 1] + v[1]; wp[a + 2] = wp[p * 3 + 2] + v[2];
  }
  forward(from = 0) { for (let i = from; i < this.n; i++) { const p = this.parent[i]; this.put(this.wq, i, p < 0 ? this.get(this.lq, i) : mul(this.get(this.wq, p), this.get(this.lq, i))); this.carry(i); } }
  world(i, q) { const p = this.parent[i]; this.carry(i); this.put(this.wq, i, q); this.put(this.lq, i, p < 0 ? q : mul(back(this.get(this.wq, p)), q)); }
  turn(name, delta) { const i = this.id[name]; this.world(i, mul(delta, this.get(this.bq, i))); }       // away from the resting pose
  aim(name, restDir, restPole, dir, pole) { this.turn(name, mul(basis(dir, pole), back(basis(restDir, restPole)))); }
  reset() { this.lq.set(this.rq); this.lp.set(this.rp); }
  hips(at, q) { this.lp[0] = at[0]; this.lp[1] = at[1]; this.lp[2] = at[2]; this.turn('Hips', q); }
  // Walking and running in step with each other: both clips follow one phase, so a foot that lands in one lands in the other. Call after the idle clip.
  gait(v, x, z, yaw, dt, k = 1) {
    const fast = clamp((v - 1.6) / 1.6, 0, 1); this.phase = (this.phase + v * dt / lerp(PACE.walk, PACE.run, fast)) % 1; k *= clamp(v / .9, 0, 1); if (!k) return;
    if (fast < 1) this.clip('walk', this.phase * this.clips.walk.length, k, x, z, yaw); if (fast) this.clip('run', (this.phase + PACE.lag) * this.clips.run.length, fast < 1 ? fast * k : k, x, z, yaw);
  }
  // Motion capture, set down at x, z and facing yaw.
  clip(name, time, k, x, z, yaw) {
    const c = this.clips[name], t = (time % c.length + c.length) % c.length / c.length * c.frames, f = Math.floor(t), g = Math.min(f + 1, c.frames), u = t - f, m = c.bones.length, turn = about(0, 1, 0, yaw), size = this.hip / c.tall;       // a clip may come from someone taller
    for (let b = 0; b < m; b++) {
      const i = c.bones[b], p = (f * m + b) * 4, r = (g * m + b) * 4, q = c.q; let v = blend(Q(q[p], q[p + 1], q[p + 2], q[p + 3]), Q(q[r], q[r + 1], q[r + 2], q[r + 3]), u); if (!i) v = mul(turn, v);
      this.put(this.lq, i, k >= 1 ? v : blend(this.get(this.lq, i), v, k));
    }
    const h = spin(turn, V(lerp(c.hips[f * 3], c.hips[g * 3], u) * size, lerp(c.hips[f * 3 + 1], c.hips[g * 3 + 1], u) * size, lerp(c.hips[f * 3 + 2], c.hips[g * 3 + 2], u) * size)); this.lp[0] = lerp(this.lp[0], h[0] + x, k); this.lp[1] = lerp(this.lp[1], h[1], k); this.lp[2] = lerp(this.lp[2], h[2] + z, k);
  }
  // A runner leans into his start, back as he brakes, and inwards round a bend. The whole body tips from the ground. Call after the clips and before tread.
  lean(v, yaw, dt, k0 = 1) {
    const o = this.tipped ??= {v, yaw, ahead: 0, aside: 0}; if (dt > 1e-5) {
      const turn = Math.atan2(Math.sin(yaw - o.yaw), Math.cos(yaw - o.yaw)) / dt, k = 1 - Math.exp(-dt * 7); o.ahead += (clamp((v - o.v) / dt * .02, -.16, .2) * Math.min(1, v) - o.ahead) * k; o.aside += (clamp(-turn * v * .012, -.16, .16) - o.aside) * k; o.v = v; o.yaw = yaw;
    }
    const ahead = o.ahead * k0, aside = o.aside * k0; if (Math.abs(ahead) + Math.abs(aside) < .003) return; const fx = Math.sin(yaw), fz = Math.cos(yaw), i = this.id.Hips, h = this.lp[1]; this.put(this.lq, i, mul(mul(about(fz, 0, -fx, ahead), about(fx, 0, fz, aside)), this.get(this.lq, i))); this.lp[0] += (fx * ahead - fz * aside) * h; this.lp[2] += (fz * ahead + fx * aside) * h;
  }
  // Remember this pose, and later flow out of it. A body in motion carries on for a moment.
  keep() { this.old.q.set(this.lq); for (let a = 0; a < 3; a++) this.old.v[a] = this.last.v[a]; this.old.at = this.last.at; this.old.p[0] = this.lp[0]; this.old.p[1] = this.lp[1]; this.old.p[2] = this.lp[2]; }
  from(k) { if (k <= 0) return; for (let i = 0; i < this.n; i++) this.put(this.lq, i, blend(this.get(this.lq, i), this.get(this.old.q, i), k)); const on = .25 * (1 - Math.exp((this.old.at - this.now) / .25)); for (let a = 0; a < 3; a++) this.lp[a] = lerp(this.lp[a], this.old.p[a] + this.old.v[a] * on, k); }
  // Two-bone reach. pole: the way the elbow or knee points.
  limb(size, upper, lower, end, target, pole, restPole) {
    const [thigh, shin] = (this.lies ??= {})[upper] ??= [unit(plus(this.restAt(lower), this.restAt(upper), -1)), unit(plus(this.restAt(end), this.restAt(lower), -1))].map(v => v.slice());       // how the two bones really lie at rest: the legs stand a little apart
    this.carry(this.id[upper]); const [a, b] = size, from = this.at(upper), to = plus(target, from, -1), reach = clamp(Math.sqrt(dot(to, to)), .12, (a + b) * .999), dir = unit(to), out = unit(plus(pole, dir, -dot(pole, dir)));
    const c = (a * a + reach * reach - b * b) / (2 * a * reach), h = a * Math.sqrt(Math.max(0, 1 - c * c)), joint = V(dir[0] * a * c + out[0] * h, dir[1] * a * c + out[1] * h, dir[2] * a * c + out[2] * h);
    this.aim(upper, thigh, restPole, joint, pole); this.aim(lower, shin, restPole, V(dir[0] * reach - joint[0], dir[1] * reach - joint[1], dir[2] * reach - joint[2]), pole);
  }
  torso(at, hipYaw, hipPitch, hipRoll, yaw, pitch, roll, look) {
    const air = Math.sin(this.now * 1.9 + this.beat); pitch -= air * .016; at[1] += air * .0025;       // breath
    const low = euler(hipYaw, hipPitch, hipRoll), top = euler(yaw, pitch, roll); this.top = Q().slice(); this.top[0] = top[0]; this.top[1] = top[1]; this.top[2] = top[2]; this.top[3] = top[3];
    this.hips(at, low); this.turn('Spine', blend(low, top, .3)); this.turn('Spine1', blend(low, top, .65)); this.turn('Spine2', top);
    if (look) {
      const e = this.at('Head'), d = plus(look, e, -1); let turn = Math.atan2(d[0], d[2]) - yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const gaze = euler(yaw + clamp(turn, -1.35, 1.35), clamp(-Math.atan2(d[1], Math.hypot(d[0], d[2])), -.7, .8)); this.turn('Neck', blend(top, gaze, .45)); this.turn('Head', gaze);
    }
  }
  // hand: where the wrist goes. elbow is in the chest's own terms. fingers and palm aim the hand.
  hand(side, target, elbow, curl = .35, fingers, palm, shrug = 0) {
    const s = side === 'Left' ? 1 : -1, out = s > 0 ? X : NX; this.turn(side + 'Shoulder', shrug ? mul(this.top, about(0, 0, 1, s * shrug)) : this.top);
    this.limb(this.arm, side + 'Arm', side + 'ForeArm', side + 'Hand', target, spin(this.top, elbow), BEHIND);
    if (fingers) this.aim(side + 'Hand', out, DOWN, fingers, palm); else { const i = this.id[side + 'Hand']; this.put(this.lq, i, this.get(this.rq, i)); this.world(i, mul(this.get(this.wq, this.parent[i]), this.get(this.rq, i))); }
    this.curl(side, curl);
  }
  // x, z: where the ankle is over a flat foot. pitch lifts the heel over the ball of the foot, or below 0 the toes over the heel.
  // A foot on the ground stays on it: if the leg is too short the heel comes up first, then the toe drags.
  foot(side, x, y, z, yaw, pitch = 0) {
    this.carry(this.id[side + 'UpLeg']); const hip = this.at(side + 'UpLeg'), most = (this.leg[0] + this.leg[1]) * .992, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const place = a => { const b = a > 0 ? BALL : HEEL, c = Math.cos(a), s = Math.sin(a), go = b - b * c + this.ankle * s; return V(x + fx * go, y + this.ankle * c + b * s, z + fz * go); };
    let at = place(pitch); if (y < .03 && far(at, hip) > most) {
      let low = Math.max(0, pitch), high = Math.max(low, 1.05); for (let i = 0; i < 6; i++) { const mid = (low + high) / 2; if (far(place(mid), hip) > most) low = mid; else high = mid; } pitch = high; at = place(pitch);
      const dx = at[0] - hip[0], dz = at[2] - hip[2], flat = Math.hypot(dx, dz), room = Math.sqrt(Math.max(0, most * most - (at[1] - hip[1]) ** 2)); if (flat > room) { at[0] = hip[0] + dx * room / flat; at[2] = hip[2] + dz * room / flat; }
    }
    this.limb(this.leg, side + 'UpLeg', side + 'Leg', side + 'Foot', at, V(fx, 0, fz), AHEAD); this.turn(side + 'Foot', euler(yaw, pitch)); this.turn(side + 'ToeBase', euler(yaw, pitch > 0 && y < .03 ? pitch * .35 : pitch));
  }
  curl(side, k) {
    const s = side === 'Left' ? -1 : 1, bend = (name, x, y, z, a) => { const i = this.id[name], p = this.get(this.bq, this.parent[i]); this.put(this.lq, i, mul(mul(back(p), about(x, y, z, a)), this.get(this.bq, i))); };
    this.bent ??= {}; if (Math.abs((this.bent[side] ?? 9) - k) < .002) return; this.bent[side] = k;
    for (const f of FINGERS) for (let i = 1; i < 4; i++) bend(`${side}Hand${f}${i}`, 0, 0, 1, s * k * BEND[i - 1]);
    bend(side + 'HandThumb2', 0, 1, 0, -s * k * .7);
  }
  // Swings the whole leg from the hip, by the least turn that brings the foot to a spot. The foot keeps its own angle.
  shift(side, dx, dy, dz) {
    const hip = this.id[side + 'UpLeg'], foot = this.id[side + 'Foot'], from = this.at(side + 'UpLeg'), now = this.at(side + 'Foot'), a = unit(plus(now, from, -1)), b = unit(V(now[0] + dx - from[0], now[1] + dy - from[1], now[2] + dz - from[2])), c = cross(a, b), w = 1 + dot(a, b), l = Math.sqrt(dot(c, c) + w * w), keep = this.get(this.wq, foot).slice();
    this.world(hip, mul(Q(c[0] / l, c[1] / l, c[2] / l, w / l), this.get(this.wq, hip))); for (const n of ['Leg', 'Foot']) { const i = this.id[side + n]; this.put(this.wq, i, mul(this.get(this.wq, this.parent[i]), this.get(this.lq, i))); this.carry(i); } this.world(foot, keep);
  }
  // Mocap feet skate a little when the stride and the ground covered don't agree. A foot that is down stays where it landed, and eases back once it lifts.
  tread(dt) {
    this.forward();
    for (const [side] of SIDES) {
      const s = this.treads[side], p = this.at(side + 'Foot'), high = p[1] - this.ankle, far_ = s.on ? Math.hypot(s.x - p[0], s.z - p[2]) : 0;
      if (high > .06 || far_ > .22) s.on = false; else if (!s.on && high < .045) { s.on = true; this.landed = side; s.x = p[0] + (s.dx || 0); s.z = p[2] + (s.dz || 0); }
      const k = Math.exp(-dt * 14); s.dx = s.on ? s.x - p[0] : (s.dx || 0) * k; s.dz = s.on ? s.z - p[2] : (s.dz || 0) * k; const lift = Math.max(0, -high);
      if (Math.abs(s.dx) + Math.abs(s.dz) + lift > .002) this.shift(side, s.dx, lift, s.dz);
    }
  }
  settle() { this.tipped = undefined; for (const s of Object.values(this.treads)) { s.on = false; s.dx = s.dz = 0; } }
  // Both eyes turn to what he watches, as far as eyes can.
  eyes() {
    const h = this.id.Head, rest = this.get(this.bq, h), turned = mul(this.get(this.wq, h), back(rest)), e = this.at('Head'), d = spin(back(turned), unit(plus(this.gaze, e, -1))), look = mul(mul(turned, euler(clamp(Math.atan2(d[0], d[2]), -.5, .5), clamp(-Math.atan2(d[1], Math.hypot(d[0], d[2])), -.3, .3))), rest).slice(), flat = mul(look, back(this.get(this.bq, h)));
    for (const [side] of SIDES) { const i = this.id[side + 'Eye']; if (i !== undefined) this.put(this.wq, i, mul(flat, this.get(this.bq, i))); }
  }
  // Hands the finished pose to the graphics chip.
  finish() {
    const l = this.last, dt = this.now - l.at; if (dt > 1e-4) { let fast = 0; for (let a = 0; a < 3; a++) { l.v[a] = a === 1 ? 0 : (this.lp[a] - l.p[a]) / dt; fast = Math.max(fast, Math.abs(l.v[a])); l.p[a] = this.lp[a]; } if (fast > 9 || dt > .2) l.v[0] = l.v[2] = 0; l.at = this.now; }       // a jump to a new mark is no speed
    this.forward(); if (this.gaze) this.eyes(); const {out, wq, wp, bq, bp} = this;
    for (let i = 0, o = 0; i < this.n; i++, o += 16) {
      const a = i * 4, b = i * 3, x1 = -bq[a], y1 = -bq[a + 1], z1 = -bq[a + 2], w1 = bq[a + 3], x0 = wq[a], y0 = wq[a + 1], z0 = wq[a + 2], w0 = wq[a + 3];
      const x = w0 * x1 + x0 * w1 + y0 * z1 - z0 * y1, y = w0 * y1 - x0 * z1 + y0 * w1 + z0 * x1, z = w0 * z1 + x0 * y1 - y0 * x1 + z0 * w1, w = w0 * w1 - x0 * x1 - y0 * y1 - z0 * z1;
      const m0 = 1 - 2 * (y * y + z * z), m1 = 2 * (x * y + z * w), m2 = 2 * (x * z - y * w), m4 = 2 * (x * y - z * w), m5 = 1 - 2 * (x * x + z * z), m6 = 2 * (y * z + x * w), m8 = 2 * (x * z + y * w), m9 = 2 * (y * z - x * w), m10 = 1 - 2 * (x * x + y * y), px = bp[b], py = bp[b + 1], pz = bp[b + 2];
      out[o] = m0; out[o + 1] = m1; out[o + 2] = m2; out[o + 4] = m4; out[o + 5] = m5; out[o + 6] = m6; out[o + 8] = m8; out[o + 9] = m9; out[o + 10] = m10; out[o + 15] = 1;
      out[o + 12] = wp[b] - m0 * px - m4 * py - m8 * pz; out[o + 13] = wp[b + 1] - m1 * px - m5 * py - m9 * pz; out[o + 14] = wp[b + 2] - m2 * px - m6 * py - m10 * pz;
    }
    this.texture.needsUpdate = true;
  }
}
export {SIDES, X, NX, DOWN, BEHIND};
