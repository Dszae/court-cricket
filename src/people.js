// The players: a skinned body, clips from motion capture, and poses solved from where hands and feet must be.
import * as THREE from 'three';
import {batAt, LEAD, FOLLOW, RELEASE} from './physics.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
export const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// Values at given times, joined smoothly. keys: [[time, value or [x, y, z]], ...]
function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) {
    const [t1, a] = keys[i - 1], [t2, b] = keys[i], h = t2 - t1, u = (t - t1) / h, p = keys[i - 2], n = keys[i + 1];
    const one = (a, b, before, after) => {
      const m1 = p ? (b - before) / (t2 - p[0]) * h : 0, m2 = n ? (after - a) / (n[0] - t1) * h : 0, u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * b + (u3 - u2) * m2;
    };
    return Array.isArray(a) ? a.map((v, k) => one(v, b[k], p?.[1][k], n?.[1][k])) : one(a, b, p?.[1], n?.[1]);
  }
  return keys[keys.length - 1][1];
}
const basis = (dir, pole) => { const x = dir.clone().normalize(), z = V().crossVectors(x, pole).normalize(), y = V().crossVectors(z, x); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };

export class Human {
  constructor(info, buffer, texture) {
    const points = new THREE.InterleavedBuffer(new Float32Array(buffer, 0, info.points * info.stride / 4), info.stride / 4), bytes = new THREE.InterleavedBuffer(new Uint8Array(buffer, 0, info.points * info.stride), info.stride), signed = new THREE.InterleavedBuffer(new Int8Array(buffer, 0, info.points * info.stride), info.stride);
    const g = new THREE.BufferGeometry(), at = (name, data, n, offset, unit) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(data, n, offset, unit));
    at('position', points, 3, 0); at('uv', points, 2, 3); at('normal', signed, 3, 20, true); at('color', bytes, 3, 24, true); at('skinIndex', bytes, 4, 28, false); at('skinWeight', bytes, 4, 32, true);
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buffer, info.points * info.stride, info.indices), 1));
    this.material = new THREE.MeshStandardMaterial({map: texture, vertexColors: true, roughness: .78, alphaTest: .45, side: THREE.DoubleSide});
    // Kit colours are stored the way screens show them.
    this.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= pow(vColor.rgb, vec3(2.2));'); };
    this.bones = info.joints.map(j => { const b = new THREE.Bone(); b.name = j.name; b.position.fromArray(j.t); b.quaternion.fromArray(j.r); return b; });
    this.root = new THREE.Group(); this.bone = {}; this.rest = {};
    info.joints.forEach((j, i) => { (j.parent < 0 ? this.root : this.bones[j.parent]).add(this.bones[i]); this.bone[j.name] = this.bones[i]; });
    this.mesh = new THREE.SkinnedMesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.root.add(this.mesh); this.root.updateMatrixWorld(true);
    const inverse = this.bones.map((_, i) => new THREE.Matrix4().fromArray(info.inverse, i * 16));
    this.mesh.bind(new THREE.Skeleton(this.bones, inverse), new THREE.Matrix4());
    for (const b of this.bones) this.rest[b.name] = {local: b.quaternion.clone(), spot: b.position.clone(), world: b.getWorldQuaternion(Q()), at: b.getWorldPosition(V())};
    this.clips = Object.fromEntries(info.clips.map(c => [c.name, c.tracks.map(([bone, path, n, start]) => ({bone, path, times: new Float32Array(buffer, start, n), values: new Float32Array(buffer, start + n * 4, n * (path === 'rotation' ? 4 : 3))}))]));
    this.length = Object.fromEntries(Object.entries(this.clips).map(([k, c]) => [k, Math.max(...c.map(t => t.times[t.times.length - 1]))]));
    const far = (a, b) => this.rest[a].at.distanceTo(this.rest[b].at);
    this.arm = [far('LeftArm', 'LeftForeArm'), far('LeftForeArm', 'LeftHand')]; this.leg = [far('LeftUpLeg', 'LeftLeg'), far('LeftLeg', 'LeftFoot')];
    this.hip = this.rest.Hips.at.y; this.ankle = this.rest.LeftFoot.at.y;
  }
  // Motion capture. Clips move on the spot; the root carries the player along.
  clip(name, time, mix = 1) {
    const t = time % this.length[name], a = Q(), b = Q();
    for (const {bone, path, times, values} of this.clips[name]) {
      let i = 0; while (i < times.length - 2 && times[i + 1] <= t) i++;
      const j = Math.min(i + 1, times.length - 1), u = j > i ? clamp((t - times[i]) / (times[j] - times[i]), 0, 1) : 0, o = this.bone[bone];
      if (path === 'rotation') o.quaternion.slerp(a.fromArray(values, i * 4).slerp(b.fromArray(values, j * 4), u), mix);
      else o.position.lerp(V().fromArray(values, i * 3).lerp(V().fromArray(values, j * 3), u), mix);
    }
  }
  save() { return this.bones.map(b => [b.quaternion.clone(), b.position.clone()]); }
  // Back towards an earlier pose, so one movement flows into the next.
  blend(pose, k) { if (k > 0) this.bones.forEach((b, i) => { b.quaternion.slerp(pose[i][0], k); b.position.lerp(pose[i][1], k); }); }
  turn(name, delta) {       // a turn in world space away from the resting pose
    const b = this.bone[name], parent = b.parent.getWorldQuaternion(Q());
    b.quaternion.copy(parent.invert().multiply(delta.clone().multiply(this.rest[name].world))); b.updateMatrixWorld(true);
  }
  aim(name, restDir, restPole, dir, pole) { this.turn(name, basis(dir, pole).multiply(basis(restDir, restPole).invert())); }
  limb([a, b], [upper, lower], target, pole, restDir, restPole, sign) {       // sign: which side of the limb the joint sticks out to
    const from = this.bone[upper].getWorldPosition(V()), to = target.clone().sub(from), far = clamp(to.length(), .12, (a + b) * .999), dir = to.normalize();
    const out = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize(), c = (a * a + far * far - b * b) / (2 * a * far), h = a * Math.sqrt(Math.max(0, 1 - c * c));
    const joint = V().addScaledVector(dir, a * c).addScaledVector(out, h), end = dir.clone().multiplyScalar(far).sub(joint);
    this.aim(upper, restDir, restPole, joint, pole.clone().multiplyScalar(sign)); this.aim(lower, restDir, restPole, end, pole.clone().multiplyScalar(sign));
  }
  // The whole body from a few targets. hips: {at, yaw, pitch, roll}, chest and look are turns in the same terms.
  pose({hips, chest, look, left, right, footL, footR}) {
    const turnOf = ({yaw = 0, pitch = 0, roll = 0}) => Q().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), base = turnOf(hips), top = turnOf(chest);
    this.root.position.set(0, 0, 0); this.root.quaternion.identity(); this.root.updateMatrixWorld(true);
    const h = this.bone.Hips; h.position.fromArray(hips.at); h.updateMatrixWorld(true); this.turn('Hips', base);
    [['Spine', .3], ['Spine1', .65], ['Spine2', 1]].forEach(([n, k]) => this.turn(n, base.clone().slerp(top, k)));
    const eyes = this.bone.Head.getWorldPosition(V()), d = V().fromArray(look).sub(eyes), gaze = turnOf({yaw: Math.atan2(d.x, d.z), pitch: -Math.atan2(d.y, Math.hypot(d.x, d.z))});
    this.turn('Neck', top.clone().slerp(gaze, .45)); this.turn('Head', gaze);
    for (const [side, s, hand, foot] of [['Left', 1, left, footL], ['Right', -1, right, footR]]) {
      if (hand.shoulder) this.turn(side + 'Shoulder', top.clone().multiply(Q().setFromEuler(new THREE.Euler(0, 0, s * hand.shoulder)))); else this.turn(side + 'Shoulder', top);
      this.limb(this.arm, [side + 'Arm', side + 'ForeArm'], V().fromArray(hand.at), hand.elbow ? V().fromArray(hand.elbow) : V(s * .5, -.7, -.5).applyQuaternion(top), V(s, 0, 0), V(0, 0, -1), 1);
      if (hand.fingers) this.aim(side + 'Hand', V(s, 0, 0), V(0, -1, 0), V().fromArray(hand.fingers), V().fromArray(hand.palm));
      else this.bone[side + 'Hand'].quaternion.copy(this.rest[side + 'Hand'].local);
      this.curl(side, hand.curl ?? .35);
      const toe = V(Math.sin(foot.yaw), 0, Math.cos(foot.yaw)), ankle = V(foot.at[0], foot.at[1] + this.ankle, foot.at[2]);
      this.limb(this.leg, [side + 'UpLeg', side + 'Leg'], ankle, foot.knee ? V().fromArray(foot.knee) : toe, V(0, -1, 0), V(0, 0, 1), 1);
      this.turn(side + 'Foot', Q().setFromEuler(new THREE.Euler(foot.pitch || 0, foot.yaw, 0, 'YXZ')));
      this.bone[side + 'ToeBase'].quaternion.copy(this.rest[side + 'ToeBase'].local);
    }
  }
  curl(side, k) {
    const s = side === 'Left' ? -1 : 1, axis = V(0, 0, 1);
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 1; i < 4; i++) {
      const b = this.bone[`${side}Hand${f}${i}`], r = this.rest[b.name], parent = this.rest[b.parent.name].world.clone().invert();
      b.quaternion.copy(parent.multiply(Q().setFromAxisAngle(axis, s * k * [1.25, 1.45, .8][i - 1])).multiply(r.world));
    }
    const b = this.bone[`${side}HandThumb2`], r = this.rest[b.name], parent = this.rest[b.parent.name].world.clone().invert();
    b.quaternion.copy(parent.multiply(Q().setFromAxisAngle(V(0, 1, 0), -s * k * .7)).multiply(r.world));
  }
  place(x, z, yaw, y = 0) { this.root.position.set(x, y, z); this.root.rotation.set(0, yaw, 0); this.root.updateMatrixWorld(true); }
  spot(name) { return this.bone[name].getWorldPosition(V()); }
}

const box = (w, h, d, color, rough = .7) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({color, roughness: rough})); m.castShadow = true; return m; };
// A flat front face and a ridge behind, like a real blade. Its origin is the point between the two hands, and it hangs down -y.
export function makeBat() {
  const bat = new THREE.Group(), s = new THREE.Shape([[-.054, .012], [.054, .012], [.054, -.006], [.012, -.042], [-.012, -.042], [-.054, -.006]].map(p => new THREE.Vector2(...p)));
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(s, {depth: .56, bevelEnabled: true, bevelSize: .004, bevelThickness: .006, bevelSegments: 2, steps: 1}), new THREE.MeshStandardMaterial({color: '#d9b26f', roughness: .55}));
  blade.rotation.x = Math.PI / 2; blade.position.y = -.16; blade.castShadow = true;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.0175, .0165, .33, 12), new THREE.MeshStandardMaterial({color: '#1b1d22', roughness: .9})); grip.position.y = .0; grip.castShadow = true;
  const label = box(.07, .2, .002, '#b3202a', .5); label.position.set(0, -.32, .0175); const band = box(.074, .03, .0025, '#f4f1e4', .5); band.position.set(0, -.32, .018);
  bat.add(blade, grip, label, band); return bat;
}

// Leg guards and helmet, fixed to the bones they protect.
export function dressBatter(h) {
  const fix = (bone, thing) => { h.root.updateMatrixWorld(true); h.bone[bone].attach(thing); };
  const white = new THREE.MeshStandardMaterial({color: '#f3f1e8', roughness: .75}), dark = new THREE.MeshStandardMaterial({color: '#10305c', roughness: .35, metalness: .1}), steel = new THREE.MeshStandardMaterial({color: '#c9ced4', roughness: .35, metalness: .6});
  const add = (bone, geometry, material, x, y, z, rx = 0, ry = 0, rz = 0, s = [1, 1, 1]) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(...s); m.castShadow = true; fix(bone, m); };
  for (const side of ['Left', 'Right']) {
    const knee = h.rest[side + 'Leg'].at, foot = h.rest[side + 'Foot'].at, up = i => foot.clone().lerp(knee, i), roll = Math.atan2(knee.x - foot.x, knee.y - foot.y);
    for (let i = -3; i <= 3; i++) { const p = up(.52), a = i * .36; add(side + 'Leg', new THREE.CapsuleGeometry(.0165, (knee.y - foot.y) * .84, 3, 8), white, p.x + Math.sin(a) * .078, p.y, p.z + .012 + Math.cos(a) * .078, .02, 0, -roll); }
    add(side + 'Leg', new THREE.CapsuleGeometry(.05, .07, 4, 12), white, knee.x, knee.y + .02, knee.z + .068, 0, 0, Math.PI / 2, [1, 1, .62]);
    add(side + 'Leg', new THREE.CapsuleGeometry(.055, .08, 4, 12), white, knee.x, knee.y + .115, knee.z + .058, -.12, 0, Math.PI / 2, [1, 1, .4]);
    for (const k of [.25, .55, .85]) { const p = up(k); add(side + 'Leg', new THREE.CylinderGeometry(.064, .064, .024, 16, 1, true), dark, p.x, p.y, p.z - .008); }
  }
  const eye = h.rest.LeftEye.at.clone().lerp(h.rest.RightEye.at, .5), c = eye.clone().add(V(0, .035, -.062));
  add('Head', new THREE.SphereGeometry(.118, 24, 14, 0, Math.PI * 2, 0, Math.PI * .5), dark, c.x, c.y, c.z, -.04, 0, 0, [.92, 1.02, 1.12]);
  add('Head', new THREE.CylinderGeometry(.1085, .106, .1, 24, 1, true, Math.PI * .5, Math.PI), dark, c.x, c.y - .048, c.z, 0, 0, 0, [1, 1, 1.1]);
  add('Head', new THREE.CylinderGeometry(.128, .132, .008, 24, 1, false, -1.05, 2.1), dark, c.x, c.y - .004, c.z + .048, .14);
  for (let i = 0; i < 4; i++) add('Head', new THREE.TorusGeometry(.112, .0028, 5, 20, Math.PI * .8), steel, c.x, c.y - .058 - i * .026, c.z + .022, Math.PI / 2, 0, Math.PI * .1, [.93, 1.12, 1]);
  for (const x of [-.04, .04]) add('Head', new THREE.CylinderGeometry(.0026, .0026, .085, 5), steel, c.x + x, c.y - .097, c.z + .139);
  dark.side = THREE.DoubleSide;
}

// Batter. Everything follows the bat, whose path is the very one the ball is tested against.
const waiting = {at: [.08, .5, -1.45], aim: 0, loft: .33, power: 1};
export class Batter {
  constructor(human) { this.h = human; this.bat = makeBat(); this.lift = 0; dressBatter(human); }
  update(now, dt, {ready, delivery, watch}) {
    const d = delivery, s = d?.plan ? d.time - d.swungAt - LEAD : null, plan = d?.plan || waiting, tap = Math.max(0, Math.sin(now * 3.2)) ** 6 * .05;
    this.lift = clamp(this.lift + (ready ? dt : -dt) / .38, 0, 1);
    const low = {hands: [.02, .76 + tap, -1.16], tilt: -.32 - tap * 2, yaw: 0}, high = batAt(plan, -LEAD);
    let k = ease(this.lift), hands = low.hands.map((v, i) => lerp(v, high.hands[i], k)), tilt = lerp(low.tilt, high.tilt, k), yaw = plan.aim * k, stride = 0, open = 0;
    if (s !== null) {
      const done = ease((s - FOLLOW - .9) / .7), b = batAt(plan, clamp(s, -LEAD, FOLLOW)), join = ease((s + LEAD) / .05);
      hands = hands.map((v, i) => lerp(lerp(v, b.hands[i], join), low.hands[i], done)); tilt = lerp(lerp(tilt, b.tilt, join), low.tilt, done); yaw = lerp(b.yaw, 0, done);
      stride = ease((s + LEAD) / LEAD) * (1 - done); open = ease((s + LEAD * .6) / (LEAD + FOLLOW * .8)) * (1 - done);
    }
    const f = V(Math.sin(yaw), 0, -Math.cos(yaw)), side = V(Math.cos(yaw), 0, Math.sin(yaw)), down = f.clone().multiplyScalar(Math.sin(tilt)).add(V(0, -Math.cos(tilt), 0)), face = f.clone().multiplyScalar(Math.cos(tilt)).add(V(0, Math.sin(tilt), 0));
    const H = V().fromArray(hands), lean = .3 + stride * .12 - open * .22, reachX = plan.at[0] * Math.max(k, stride);
    const hipZ = -1.0 - .28 * stride - .12 * open, hipX = -.5 + reachX * .7 + .04 * stride, face0 = Math.PI / 2;
    const wrist = (along, palm, out = .075) => H.clone().addScaledVector(down, along).addScaledVector(side, -out).addScaledVector(palm, -.035).toArray();
    const back = face.clone().negate(), over = side.toArray();
    this.h.pose({
      hips: {at: [hipX, this.h.hip * (.9 - .035 * stride + .03 * open), hipZ], yaw: face0 + .1 + open * .55, pitch: .12},
      chest: {yaw: face0 + .05 + open * 1.05 - .22 * k * (1 - stride), pitch: lean, roll: .04},
      look: watch, left: {at: wrist(-.075, back), fingers: over, palm: back.toArray(), curl: 1, elbow: [-.25, -.35 + .8 * k * (1 - open), -1]}, right: {at: wrist(.035, face), fingers: over, palm: face.toArray(), curl: 1, elbow: [-.4, -.75, .75]},
      footL: {at: [lerp(-.42, -.33 + reachX * .7, stride), .1 * Math.sin(Math.PI * clamp(stride, 0, 1)) * (stride < 1 ? 1 : 0), lerp(-1.2, -1.62, stride)], yaw: face0 + .15 + stride * .55},
      footR: {at: [-.42, .04 * open, -.72 - .1 * open], yaw: face0 - .08 + open * .3, pitch: .75 * open},
    });
    this.bat.position.copy(H); this.bat.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, down.clone().negate(), side.clone().cross(down.clone().negate())));
  }
}

// Bowler. t is time from the moment the ball leaves the hand.
export const RUNUP = 1.75;       // short, the court ends just behind the bowler
const SPEED = 5.6, LANE = RELEASE[0] + .2, C = RELEASE[2];       // C: where the hand lets go
const hipsKeys = [[-.42, [0, 1.06, -1.95]], [-.24, [0, .97, -1.2]], [-.09, [0, .93, -.62]], [0, [-.02, .95, -.3]], [.16, [-.05, .9, .22]], [.4, [-.04, .92, 1.0]], [.75, [0, .95, 1.75]], [1.1, [0, .97, 2.05]]];
export class Bowler {
  constructor(human) { this.h = human; this.t = -9; }
  hand() { return this.h.spot('RightHand').lerp(this.h.spot('RightHandMiddle2'), 1.05); }
  update(now, t, watch) {
    const h = this.h, carry = () => { h.bones.forEach(b => { const r = h.rest[b.name]; b.quaternion.copy(r.local); b.position.copy(r.spot); }); };
    if (t < -RUNUP) { carry(); h.place(LANE, C - 1.95 - (RUNUP - .42) * SPEED, 0, 0); h.clip('idle', now); h.curl('Right', .55); h.root.updateMatrixWorld(true); return; }
    if (t < -.42) {
      const start = ease((t + RUNUP) / .5), gone = (t + RUNUP) * SPEED; carry();
      h.place(LANE, C - 1.95 - (RUNUP - .42) * SPEED + gone * (1 - .25 * (1 - start)) - (1 - start) * .0, 0); if (start < 1) h.clip('idle', now); h.clip('run', (t + RUNUP) * 1.05, start); h.curl('Right', .55); h.root.updateMatrixWorld(true);
      this.from = null; return;
    }
    if (!this.from) {       // the pose at the end of the run, in the delivery's own frame
      this.last = h.save(); const p = h.spot('Hips'); this.last[0][1].copy(p); this.from = true;
    }
    const a = track([[-.42, -.9], [-.3, -.1], [-.17, 1.05], [-.08, 2.05], [0, 3.22], [.07, 4.35], [.16, 5.5], [.32, 6.1], [.8, 6.25]], t), spread = track([[-.42, .15], [-.1, .16], [0, .02], [.1, -.25], [.25, -.75], [.8, -.1]], t);
    const chestYaw = track([[-.42, -.5], [-.24, -1.2], [-.08, -.75], [0, .1], [.14, .85], [.4, .5], [1, 0]], t), pitch = track([[-.42, .02], [-.24, -.2], [-.08, -.06], [0, .3], [.16, .95], [.4, .6], [.8, .15], [1.1, .05]], t), roll = track([[-.42, 0], [-.12, .1], [0, .3], [.2, .1], [.6, 0]], t);
    const hips = track(hipsKeys, t), hipYaw = track([[-.42, -.3], [-.2, -.95], [-.05, -.15], [.1, .35], [.5, .1], [1, 0]], t);
    const step = (keys) => track(keys, t), foot = p => [LANE + p[0], Math.max(0, p[1]), C + p[2]];
    const footR = foot(step([[-.42, [-.1, .3, -2.2]], [-.24, [-.02, .02, -1.42]], [-.22, [-.02, 0, -1.4]], [-.04, [-.02, .02, -1.36]], [.12, [-.08, .38, -.5]], [.32, [-.08, .06, .95]], [.38, [-.08, 0, 1.05]], [.72, [-.1, .0, 1.08]], [.95, [-.12, .05, 1.75]], [1.1, [-.12, 0, 1.95]]]));
    const footL = foot(step([[-.42, [.08, .12, -1.7]], [-.24, [.1, .5, -.9]], [-.09, [.02, .02, .18]], [-.07, [.02, 0, .2]], [.3, [.02, .02, .22]], [.5, [.1, .22, 1.1]], [.7, [.12, 0, 1.9]], [1.1, [.12, 0, 2.02]]]));
    const top = Q().setFromEuler(new THREE.Euler(pitch, chestYaw, roll, 'YXZ'));
    const swing = V(-Math.sin(spread) * .9, -Math.cos(a), -Math.sin(a)).normalize(), shoulder = h.bone.RightArm.getWorldPosition(V()), reach = (h.arm[0] + h.arm[1]) * track([[-.42, .62], [-.26, .8], [-.14, .985], [.12, .985], [.3, .8], [.8, .72]], t);
    const pose = () => h.pose({
      hips: {at: [LANE + hips[0], h.hip * hips[1], C + hips[2]], yaw: hipYaw, pitch: pitch * .35, roll: roll * .4}, chest: {yaw: chestYaw, pitch, roll}, look: watch,
      right: {at: this.target.toArray(), curl: t < 0 ? .6 : .25, elbow: V(-.4, -.5, -.7).applyQuaternion(top).toArray(), fingers: swing.toArray(), palm: V(0, -Math.cos(a + Math.PI / 2), -Math.sin(a + Math.PI / 2)).toArray(), shoulder: -.32 * Math.max(0, Math.sin(clamp(a - 1.4, 0, Math.PI)))},
      left: {at: V().fromArray(track([[-.42, [.12, .02, .42]], [-.26, [.06, .5, .28]], [-.1, [.14, .32, .5]], [0, [.18, -.25, .3]], [.14, [.3, -.35, -.25]], [.45, [.22, -.42, .1]], [1, [.12, -.5, .08]]], t)).add(this.left || V(LANE + .2, 1.45, C)).toArray(), curl: .4},
      footL: {at: footL, yaw: track([[-.42, 0], [-.1, -.15], [.5, 0]], t), pitch: track([[-.42, .3], [-.16, -.35], [-.06, 0], [.28, .1], [.42, .8], [.7, 0]], t)}, footR: {at: footR, yaw: track([[-.42, -.2], [-.24, -1.1], [0, -.7], [.3, 0]], t), pitch: track([[-.42, .5], [-.24, 0], [-.1, .15], [.05, .95], [.3, .1], [.4, 0]], t)},
    });
    this.target ??= shoulder.clone(); pose();
    // The arm is hung from where the shoulder ended up, then the hand meets the true release point.
    const settle = () => { const s = h.spot('RightArm'); this.target = s.addScaledVector(swing, reach); this.left = h.spot('LeftArm'); };
    settle(); pose();
    const near = 1 - ease(Math.abs(t) / .07);
    if (near > 0) { const miss = V().fromArray(RELEASE).sub(this.hand()); this.target.addScaledVector(miss, near); pose(); }
    const into = 1 - ease((t + .42) / .14); h.blend(this.last, into);
    const out = ease((t - 1.0) / .5);
    if (out > 0) { const p = h.spot('Hips'); this.mix = h.save(); const y = h.rest.Hips; h.clip('idle', now, out); h.bone.Hips.position.lerpVectors(this.mix[0][1], V(p.x, y.at.y, p.z), out); }
    h.root.updateMatrixWorld(true);
  }
}

// Umpire. Stands behind the far stumps and signals the result.
export class Umpire {
  constructor(human) { this.h = human; this.k = 0; this.sign = null; }
  update(now, dt, sign) {
    const h = this.h; if (sign) this.sign = sign; this.k = clamp(this.k + (sign ? dt : -dt) / .35, 0, 1);
    h.bones.forEach(b => { const r = h.rest[b.name]; b.quaternion.copy(r.local); b.position.copy(r.spot); }); h.place(-.45, -22, 0); h.clip('idle', now + 1.3); h.root.updateMatrixWorld(true);
    if (!this.k) return;
    const before = h.save(), k = ease(this.k), raise = side => { const s = side === 'Left' ? 1 : -1, p = h.spot(side + 'Arm'); return [p, s]; };
    const arm = (side, dir, fingers, curl) => { const [p, s] = raise(side); h.limb(h.arm, [side + 'Arm', side + 'ForeArm'], p.clone().addScaledVector(dir.normalize(), .52), V(s * .6, -.6, -.4), V(s, 0, 0), V(0, 0, -1), 1); h.aim(side + 'Hand', V(s, 0, 0), V(0, -1, 0), fingers, V(0, 0, 1)); h.curl(side, curl); };
    if (this.sign === 'six') { arm('Left', V(.18, 1, .08), V(0, 1, 0), .1); arm('Right', V(-.18, 1, .08), V(0, 1, 0), .1); }
    else if (this.sign === 'four') arm('Right', V(-.35 + Math.sin(now * 7) * .8, -.02, .8), V(Math.sin(now * 7) * .8, 0, .7), .1);
    else if (this.sign === 'out') { arm('Right', V(-.1, .95, .4), V(0, 1, 0), 1); for (let i = 1; i < 4; i++) h.bone['RightHandIndex' + i].quaternion.copy(h.rest['RightHandIndex' + i].local); }
    h.blend(before, 1 - k); h.root.updateMatrixWorld(true);
  }
}
