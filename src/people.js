// The batter, the bowler and the umpire. Poses are solved from where bat, hands and feet must be; running and resting are motion capture.
import * as THREE from 'three';
import {lit, surface} from './scene.js';
import {Rig, V, clamp, lerp, ease, plus, mix, cross, dot, far, unit, spin, axes, blend, track, mul, about, SIDES} from './rig.js';
import {batAt, RELEASE, LIFT} from './physics.js';
import {SWING} from './config.js';

const HALF = Math.PI / 2;

const wave = v => Math.sin(v * Math.PI * 2);
const GRAIN = surface(64, (u, v) => .55 + .25 * wave(5 * u + .12 * wave(v)) + .2 * wave(13 * u + .2 * wave(2 * v)), {bump: .35, repeat: [9, 1.6], low: .78}), RUBBER = surface(32, (u, v) => .5 + .5 * wave(2 * v + u), {bump: 1.2, repeat: [1, 9]});       // willow, whose grain runs down the blade, and a ribbed grip
// A flat front face, a ridge behind, a splice and a rubber grip. The origin is between the two hands and the blade hangs down -y.
export function makeBat() {
  const bat = new THREE.Group(), s = new THREE.Shape([[-.054, .012], [.054, .012], [.054, -.006], [.012, -.042], [-.012, -.042], [-.054, -.006]].map(p => new THREE.Vector2(...p))), wood = lit(new THREE.MeshStandardMaterial({color: '#e0bf84', roughness: .55, ...GRAIN}));
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(s, {depth: .56, bevelEnabled: true, bevelSize: .004, bevelThickness: .006, bevelSegments: 2, steps: 1}), wood); blade.rotation.x = HALF; blade.position.y = -.16;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.016, .03, .06, 10), wood); neck.position.y = -.14;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.0175, .0165, .27, 10), lit(new THREE.MeshStandardMaterial({color: '#1b1d22', roughness: .9, ...RUBBER}))); grip.position.y = .025;
  const box = (w, h, d, y, z, color) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lit(new THREE.MeshStandardMaterial({color, roughness: .4}))); m.position.set(0, y, z); return m; };
  const label = box(.072, .2, .002, -.32, .0175, '#b3202a'), band = box(.076, .028, .003, -.3, .018, '#f4f1e4'); bat.add(blade, neck, grip, label, band); bat.paint = c => { wood.color.set(c.wood); grip.material.color.set(c.grip); label.material.color.set(c.label); band.material.color.set(c.band); }; return bat;
}

// Pads, helmet and gloves, joined onto the body so they cost nothing extra to draw.
export const GEAR = {pad: 0xf3f1e8, strap: 0x10305c, helmet: 0x10305d, steel: 0xc9ced4, glove: 0xf1efe6};
export function gear(rig) {
  const parts = [], shine = {[GEAR.pad]: .12, [GEAR.strap]: .1, [GEAR.helmet]: .75, [GEAR.steel]: .7, [GEAR.glove]: .1}, add = (bone, geometry, color, x, y, z, rx = 0, ry = 0, rz = 0, s = [1, 1, 1]) => { geometry.scale(...s); geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); parts.push({bone, geometry, color, gloss: shine[color]}); };
  for (const [side] of SIDES) {
    const knee = rig.restAt(side + 'Leg'), foot = rig.restAt(side + 'Foot'), roll = Math.atan2(knee[0] - foot[0], knee[1] - foot[1]), up = k => mix(foot, knee, k);
    for (let i = -3; i <= 3; i++) { const p = up(.52), a = i * .36; add(side + 'Leg', new THREE.CapsuleGeometry(.0165, (knee[1] - foot[1]) * .84, 2, 6), GEAR.pad, p[0] + Math.sin(a) * .078, p[1], p[2] + .012 + Math.cos(a) * .078, .02, 0, -roll); }
    add(side + 'Leg', new THREE.CapsuleGeometry(.05, .07, 3, 10), GEAR.pad, knee[0], knee[1] + .02, knee[2] + .068, 0, 0, HALF, [1, 1, .62]); add(side + 'Leg', new THREE.CapsuleGeometry(.055, .08, 3, 10), GEAR.pad, knee[0], knee[1] + .115, knee[2] + .058, -.12, 0, HALF, [1, 1, .4]);
    for (const k of [.25, .55, .85]) { const p = up(k); add(side + 'Leg', new THREE.CylinderGeometry(.064, .064, .024, 12, 1, true), GEAR.strap, p[0], p[1], p[2] - .008); }
    const wrist = rig.restAt(side + 'Hand'), hand = rig.restAt(side + 'HandMiddle1'), d = unit(plus(hand, wrist, -1)); add(side + 'Hand', new THREE.CylinderGeometry(.043, .048, .085, 12), GEAR.glove, wrist[0] - d[0] * .012, wrist[1] - d[1] * .012, wrist[2], 0, 0, Math.atan2(-d[0], d[1]), [1, 1, .8]);
  }
  const l = rig.restAt('LeftEye'), r = rig.restAt('RightEye'), x = (l[0] + r[0]) / 2, y = l[1] + .035, z = l[2] - .062;
  add('Head', new THREE.SphereGeometry(.118, 18, 10, 0, Math.PI * 2, 0, HALF), GEAR.helmet, x, y, z, -.04, 0, 0, [.92, 1.02, 1.12]); add('Head', new THREE.CylinderGeometry(.1085, .106, .1, 18, 1, true, HALF, Math.PI), GEAR.helmet, x, y - .048, z, 0, 0, 0, [1, 1, 1.1]); add('Head', new THREE.CylinderGeometry(.128, .132, .008, 18, 1, false, -1.05, 2.1), GEAR.helmet, x, y - .004, z + .048, .14);
  for (let i = 0; i < 4; i++) add('Head', new THREE.TorusGeometry(.112, .0032, 4, 14, Math.PI * .8), GEAR.steel, x, y - .058 - i * .026, z + .022, HALF, 0, Math.PI * .1, [.93, 1.12, 1]);
  for (const q of [-.04, .04]) add('Head', new THREE.CylinderGeometry(.003, .003, .085, 4), GEAR.steel, x + q, y - .097, z + .139);
  return parts;
}
// Bare hands become gloves: a little thicker and white.
function gloves(rig) {
  const {view, rows, stride: W} = rig, names = Object.entries(rig.id).filter(([n]) => /Hand/.test(n)).map(([, i]) => i);
  for (let i = 0; i < rig.count; i++) {
    const o = i * W; let top = 0; for (let k = 1; k < 4; k++) if (rows[o + 32 + k] > rows[o + 32 + top]) top = k;
    if (rows[o + 24] !== 255 || rows[o + 25] !== 255 || !names.includes(rows[o + 28 + top])) continue;
    for (let k = 0; k < 3; k++) view.setFloat32(o + k * 4, view.getFloat32(o + k * 4, true) + view.getInt8(o + 20 + k) / 127 * .0075, true);
    view.setFloat32(o + 12, 1900 / 2048, true); view.setFloat32(o + 16, 900 / 1024, true); rows[o + 24] = GEAR.glove >> 16; rows[o + 25] = GEAR.glove >> 8 & 255; rows[o + 26] = GEAR.glove & 255;
  }
}

const frame = (down, face) => { const d = unit(down), f = unit(plus(face, d, -dot(face, d))); return axes(cross(f, d), V(-d[0], -d[1], -d[2]), f); };
const fixed = a => a.slice();
const STANCE = {hands: [-.1, .79, -1.02], q: fixed(frame([.1, -.96, .22], [.12, 0, -1]))}, TURN = {hands: [-.17, .95, -.84], q: fixed(frame([.12, -.1, .98], [.25, -.7, -.1]))}, HIGH = {hands: LIFT.hands, q: fixed(frame(LIFT.down, LIFT.face))};
// How far hips and chest open in each kind of shot, how much he leans, and where the feet go.
const STYLE = {
  drive: {hips: .75, chest: 1.15, lean: .3, up: .06, roll: -.17, gap: .3}, leg: {hips: 1.75, chest: 2.3, lean: .24, up: .1, roll: .05, gap: .4}, off: {hips: .05, chest: .55, lean: .3, up: .2, roll: .06, gap: .42}, block: {hips: .15, chest: .2, lean: .46, up: .4, roll: -.16, gap: .2},
};
// Colours each body was packed with, and the kit that replaces them. skin tints face and arms.
const WORN = {
  batter: {shirt: [0x09346b], side: [0x12386b], legs: [0x122a50, GEAR.helmet], dark: [0x102548, GEAR.strap], trim: [0xf2c230]}, bowler: {shirt: [0xa91d26], side: [0xa8232b], legs: [0x7d121b], dark: [0x711017], trim: [0xf4f4f0]}, umpire: {shirt: [0xf3f3ef], side: [], legs: [0x161b20], dark: [0x13171c], trim: [0x22262b, 0xf4f4f0]},
};
const shade = c => (c >> 16) * .88 << 16 | (c >> 8 & 255) * .88 << 8 | (c & 255) * .88;
export function dress(rig, body, kit, skin = 0xffffff) {
  const key = [kit.name, skin].join(); if (rig.wears === key) return; rig.wears = key; const to = {...kit, dark: shade(kit.legs)}, changes = {[0xffffff]: skin}; for (const [part, from] of Object.entries(WORN[body])) for (const c of from) changes[c] = to[part]; rig.paint(changes);
}
// Between balls a figure jumps to its mark behind a camera cut. During play it flows from one state to the next.
function enter(who, state, now) { if (who.state !== state) { if (who.state) { who.rig.keep(); who.since = now; } else who.since = -99; who.state = state; } return now - who.since; }
const WALK = .62;       // seconds of the walking clip per metre
// Hand to the fingers' roots, for holding things.
const fist = (r, side) => mix(r.at(side + 'Hand'), r.at(side + 'HandMiddle1'), .85);

export class Batter {
  constructor(info, buffer, texture, quality) { this.rig = new Rig(info, buffer, texture, {dress: gear, quality}); gloves(this.rig); this.bat = makeBat(); this.lift = 0; this.state = null; this.run = 0; this.since = 0; this.hands = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.step = [0, 0, 0]; }
  // Away from the crease, bat in the right hand. mood: 'raise' lifts the bat to the crowd, 'down' drops the head.
  away(now, dt, {x, z, yaw, v = 0, mood = 'run', watch}) {
    const r = this.rig, age = enter(this, mood, now), first = age < .28; if (age < dt * 1.5) { this.from ??= {p: this.bat.position.clone(), q: this.bat.quaternion.clone()}; this.from.p.copy(this.bat.position); this.from.q.copy(this.bat.quaternion); }
    this.run += v * dt * (v > 2.4 ? STRIDE : WALK); this.lift = 0; r.bent = null; r.reset(); r.clip('idle', now, 1, x, z, yaw); const fast = clamp((v - 1.8) / 1.4, 0, 1); if (v > .05 && fast < 1) r.clip('walk', this.run, clamp(v, 0, 1), x, z, yaw); if (fast) r.clip('run', this.run, fast, x, z, yaw);
    r.forward(); const fx = Math.sin(yaw), fz = Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw); r.top = about(0, 1, 0, yaw).slice(); let down = unit(V(fx * .55 - sx * .2, -.85, fz * .55 - sz * .2)); const shoulder = r.at('RightArm');
    if (mood === 'raise') { const k = ease(age / .5), wave = Math.sin(now * 2.2) * .06; r.hand('Right', mix(r.at('RightHand'), plus(shoulder, unit(V(-sx * .35 + fx * .25, 1, -sz * .35 + fz * .25)), .5 + wave), k), V(-.7, -.5, -.3), .95); down = unit(mix(down, V(-sx * .12, 1, -sz * .12), k)); }
    else { r.curl('Right', .95); if (mood === 'down') { const i = r.id.Neck; r.put(r.lq, i, mul(r.get(r.lq, i), about(1, 0, 0, .55 * ease(age / .5)))); } }
    if (watch && mood === 'run' && v < .5) { const i = r.id.Neck, e = r.at('Head'); let a = Math.atan2(watch[0] - e[0], watch[2] - e[2]) - yaw; a = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1, 1); r.put(r.lq, i, mul(r.get(r.lq, i), about(0, 1, 0, a))); }
    r.from(1 - ease(age / .28)); r.finish(); const grip = plus(fist(r, 'Right'), down, .03), q = frame(down, V(fx, .2, fz)), b = this.bat; b.position.set(grip[0], grip[1], grip[2]); b.quaternion.set(q[0], q[1], q[2], q[3]);
    if (first && this.from) { const k = ease(age / .28); b.quaternion.slerpQuaternions(this.from.q, b.quaternion.clone(), k); }
  }
  update(now, dt, {ready, delivery: d, watch}) {
    enter(this, 'bat', now); const out = d?.charge ? d.out() : 0, tread = Math.abs(Math.sin(out * 3.9)) * .1;
    const r = this.rig, plan = d?.plan, s = plan ? d.moment() : null, tap = Math.max(0, Math.sin(now * 3.1)) ** 8 * (ready ? 0 : 1); this.lift = clamp(this.lift + (ready ? dt : -dt) / .42, 0, 1);
    const k = ease(this.lift), half = clamp(k * 2, 0, 1), rest = clamp(k * 2 - 1, 0, 1);
    let hands = k < .5 ? mix(STANCE.hands, TURN.hands, half) : mix(TURN.hands, HIGH.hands, rest), q = k < .5 ? blend(STANCE.q, TURN.q, half) : blend(TURN.q, HIGH.q, rest); hands[1] += tap * .035; hands[2] -= out;
    let open = 0, stride = 0, done = 0, near = 0, style = STYLE.drive, contact = hands;
    if (s !== null) {
      const L = plan.lead, F = SWING.follow, b = batAt(plan, clamp(s, -L, F)), join = ease((s + L) / .05); done = ease((s - F - .7) / .75);
      style = STYLE[plan.pose]; contact = batAt(plan, 0).hands;
      hands = mix(mix(hands, b.hands, join), V(STANCE.hands[0], STANCE.hands[1], STANCE.hands[2] - out), done); q = blend(blend(q, frame(b.down, b.face), join), STANCE.q, done);
      stride = ease((s + L) / (L * .92)) * (1 - done); open = ease((s + L) / (L + F * .8)) * (1 - done); near = ease((s - .02) / F) * (1 - done);
    }
    this.hands[0] = hands[0]; this.hands[1] = hands[1]; this.hands[2] = hands[2]; this.q[0] = q[0]; this.q[1] = q[1]; this.q[2] = q[2]; this.q[3] = q[3];
    // Body: coil with the backlift, stride to the ball, then unwind.
    const coil = k * (1 - stride), hipYaw = HALF + .12 + style.hips * open - .05 * coil, yaw = HALF + .24 + style.chest * open - .32 * coil, at = HALF + .24 + style.chest * .45;
    const lean = lerp(lerp(.36, .3, k), lerp(style.lean, style.up, near), stride), roll = style.roll * stride * (1 - near * .7), cx = contact[0] - Math.sin(at) * style.gap, cz = contact[2] - Math.cos(at) * style.gap;
    let hx = lerp(-.56, cx, stride), hz = lerp(-1.0 + .05 * coil - out, cz, stride), hy = r.hip * lerp(lerp(.9, .885, k), style === STYLE.block ? .84 : .87 + .06 * near, stride);
    const tall = clamp((contact[1] - .95) * 1.6, 0, 1) * stride; hy = lerp(hy, r.hip * .97, tall); const bend = lerp(lean, .1, tall * (1 - near));       // up on his toes for a high ball
    const grip = V(hands[0], hands[1], hands[2]), down = spin(q, V(0, -1, 0)), face = spin(q, V(0, 0, 1)), over = spin(q, V(-1, 0, 0)), fingers = unit(plus(over, down, .38));
    const wrist = (along, side) => { const p = plus(plus(grip, down, along), fingers, -.082); return plus(p, face, -side * .034); }, left = wrist(-.085, -1), right = wrist(.045, 1);
    // Both hands stay on the handle: if an arm is too short the whole body goes with it.
    for (let i = 0; i < 3; i++) {
      r.torso(V(hx, hy, hz), hipYaw, .1 + bend * .35, roll * .3, yaw, bend, roll, i === 2 ? watch : null); if (i === 2) break;
      const reach = (r.arm[0] + r.arm[1]) * .965; let mx = 0, my = 0, mz = 0;
      for (const [side] of SIDES) { r.turn(side + 'Shoulder', r.top); r.carry(r.id[side + 'Arm']); const a = r.at(side + 'Arm'), t = side === 'Left' ? left : right, over = far(a, t) - reach; if (over > 0) { const u = unit(plus(t, a, -1)); mx += u[0] * over; my += u[1] * over * .5; mz += u[2] * over; } }
      hx += mx; hy = Math.min(r.hip * .97, hy + my); hz += mz;
    }
    const high = coil + (s !== null ? near : 0);
    r.hand('Left', left, V(lerp(.55, .75, high), lerp(-.7, .35, clamp(coil + open * 1.2, 0, 1)), .35), 1, fingers, V(-face[0], -face[1], -face[2])); r.hand('Right', right, V(-.7, lerp(-.75, -.45, high), -.15), 1, fingers, face);
    const lift = Math.sin(Math.PI * clamp(stride, 0, 1)) * (s !== null && s < .02 ? .09 : 0), flatOff = style === STYLE.off, leg = style === STYLE.leg, k1 = flatOff ? 0 : stride, k2 = flatOff || leg ? stride : 0;
    r.foot('Left', lerp(-.57, leg ? cx - .26 : cx - .02, k1), lift * (k1 ? 1 : 0) + tread * (1 - k1), lerp(-1.24 - out, leg ? cz - .2 : cz - .36, k1), HALF + .22 + (leg ? 1.2 : .6) * k1, -.15 * lift * 8);
    r.foot('Right', lerp(-.57, flatOff ? cx + .04 : cx + .1, k2), (k2 ? lift * .7 : 0) + .05 * near * (leg || flatOff ? 0 : 1) + (.1 - tread) * (1 - k2) * (out > .05 && out < 1.15 ? 1 : 0), lerp(-.76 - out, flatOff ? cz + .24 : cz + .27, k2) - (k2 ? 0 : .06 * near), HALF - .06 + (leg ? .9 : .35) * open, .7 * near * (flatOff ? 0 : leg ? .3 : 1));
    r.finish(); this.bat.position.set(grip[0], grip[1], grip[2]); this.bat.quaternion.set(q[0], q[1], q[2], q[3]);
  }
}

// Bowler. t is time from the moment the ball leaves his hand.
export const RUNUP = 1.75;       // short, the court ends just behind him
const SPEED = 5.6, LANE = RELEASE[0] + .2, C = RELEASE[2], MARK = C - 1.95 - (RUNUP - .42) * SPEED, STRIDE = .188;       // STRIDE: seconds of the running clip per metre
const HIPS = [[-.42, [0, 1.06, -1.95]], [-.24, [0, .97, -1.2]], [-.09, [0, .93, -.62]], [0, [-.02, .95, -.3]], [.16, [-.05, .9, .22]], [.4, [-.04, .92, 1.0]], [.75, [0, .95, 1.75]], [1.1, [0, .97, 2.05]]];
const ARM = [[-.42, -.9], [-.3, -.1], [-.17, 1.05], [-.08, 2.05], [0, 3.22], [.07, 4.35], [.16, 5.5], [.32, 6.1], [.8, 6.25]], SPREAD = [[-.42, .15], [-.1, .16], [0, .02], [.1, -.25], [.25, -.75], [.8, -.1]], REACH = [[-.42, .62], [-.26, .8], [-.14, .985], [.12, .985], [.3, .8], [.8, .72]];
const CHEST = [[-.42, -.5], [-.24, -1.2], [-.08, -.75], [0, .1], [.14, .85], [.4, .5], [1, 0]], PITCH = [[-.42, .02], [-.24, -.2], [-.08, -.06], [0, .3], [.16, .95], [.4, .6], [.8, .15], [1.1, .05]], ROLL = [[-.42, 0], [-.12, .1], [0, .3], [.2, .1], [.6, 0]], HIPYAW = [[-.42, -.3], [-.2, -.95], [-.05, -.15], [.1, .35], [.5, .1], [1, 0]];
const FOOTR = [[-.42, [-.1, .3, -2.2]], [-.24, [-.02, .02, -1.42]], [-.22, [-.02, 0, -1.4]], [-.04, [-.02, .02, -1.36]], [.12, [-.08, .38, -.5]], [.32, [-.08, .06, .95]], [.38, [-.08, 0, 1.05]], [.72, [-.1, .0, 1.08]], [.95, [-.12, .05, 1.75]], [1.1, [-.12, 0, 1.95]]], FOOTL = [[-.42, [.08, .12, -1.7]], [-.24, [.1, .5, -.9]], [-.09, [.02, .02, .18]], [-.07, [.02, 0, .2]], [.3, [.02, .02, .22]], [.5, [.1, .22, 1.1]], [.7, [.12, 0, 1.9]], [1.1, [.12, 0, 2.02]]];
const YAWL = [[-.42, 0], [-.1, -.15], [.5, 0]], TIPL = [[-.42, .3], [-.16, -.35], [-.06, 0], [.28, .1], [.42, .8], [.7, 0]], YAWR = [[-.42, -.2], [-.24, -1.1], [0, -.7], [.3, 0]], TIPR = [[-.42, .5], [-.24, 0], [-.1, .15], [.05, .95], [.3, .1], [.4, 0]], LEFT = [[-.42, [.12, .02, .42]], [-.26, [.06, .5, .28]], [-.1, [.14, .32, .5]], [0, [.18, -.25, .3]], [.14, [.3, -.35, -.25]], [.45, [.22, -.42, .1]], [1, [.12, -.5, .08]]];
export class Bowler {
  constructor(info, buffer, texture, quality, {like, dress: gear_} = {}) { this.rig = new Rig(info, buffer, texture, {quality, like, dress: gear_}); if (gear_) gloves(this.rig); this.state = null; this.run = 0; this.squat = 0; this.reach = 0; this.since = 0; }
  hand() { return mix(this.rig.at('RightHand'), this.rig.at('RightHandMiddle2'), 1.05); }
  palms() { return this.one ? this.hand() : mix(this.hand(), mix(this.rig.at('LeftHand'), this.rig.at('LeftHandMiddle2'), 1.05), .5); }
  enter(state, now) { return enter(this, state, now); }
  update(now, dt, t, {watch, field, delivery, glad = 0}) {
    const r = this.rig;
    if (t < -.42) {
      const start = ease((t + RUNUP) / .5), gone = Math.max(0, t + RUNUP) * SPEED; this.enter(t < -RUNUP ? 'mark' : 'run', now); this.reach = 0; r.reset(); r.clip('idle', now, 1, LANE, MARK + gone * (1 - .25 * (1 - start)), 0); if (start > 0) r.clip('run', gone * STRIDE, start, LANE, MARK + gone * (1 - .25 * (1 - start)), 0);
      r.bent = null; r.curl('Right', .55); return r.finish();
    }
    if (t < 1.1 && !(field && field.mode !== 'watch' && field.v > .15)) { const in_ = this.enter('bowl', now); this.bowl(t, watch); r.from(1 - ease(in_ / .14)); return r.finish(); }
    this.field(now, dt, watch, field, delivery, {glad});
  }
  bowl(t, watch) {
    const r = this.rig, a = track(ARM, t), spread = track(SPREAD, t), pitch = track(PITCH, t), roll = track(ROLL, t), h = track(HIPS, t), at = V(LANE + h[0], r.hip * h[1], C + h[2]);
    const swing = unit(V(-Math.sin(spread) * .9, -Math.cos(a), -Math.sin(a))), palm = V(0, Math.sin(a), -Math.cos(a)), shrug = -.32 * Math.max(0, Math.sin(clamp(a - 1.4, 0, Math.PI))), elbow = V(-.4, -.5, -.7), reach = (r.arm[0] + r.arm[1]) * track(REACH, t), near = 1 - ease(Math.abs(t) / .07);
    const body = () => { r.torso(at, track(HIPYAW, t), pitch * .35, roll * .4, track(CHEST, t), pitch, roll, watch); r.turn('RightShoulder', mul(r.top, about(0, 0, 1, -shrug))); r.carry(r.id.RightArm); const from = r.at('RightArm'); r.hand('Right', plus(from, swing, reach), elbow, t < 0 ? .6 : .25, swing, palm, shrug); };
    body();
    // The arm hangs from the shoulder. At the moment of release the body leans the last bit, so the hand meets the true release point.
    if (near > 0) { r.forward(r.id.RightHand); const miss = plus(RELEASE, this.hand(), -1); at[0] += miss[0] * near; at[1] += miss[1] * near; at[2] += miss[2] * near; body(); }
    r.turn('LeftShoulder', r.top); r.carry(r.id.LeftArm); r.hand('Left', plus(r.at('LeftArm'), track(LEFT, t)), V(.5, -.7, -.5), .4);
    const L = track(FOOTL, t), R = track(FOOTR, t); r.foot('Left', LANE + L[0], Math.max(0, L[1]), C + L[2], track(YAWL, t), track(TIPL, t)); r.foot('Right', LANE + R[0], Math.max(0, R[1]), C + R[2], track(YAWR, t), track(TIPR, t));
  }
  // Knees bent and hands ready, a run to the ball, then both hands go to it.
  field(now, dt, watch, f, d, {glad = 0, keeper = false} = {}) {
    const r = this.rig, age = this.enter('field', now), one = this.one = !!f?.oneHand, x = f ? f.p[0] : .55, z = f ? f.p[1] : -16.4, yaw = f ? f.face : 0, v = f ? f.v : 0, got = f?.mode === 'got', goal = f?.goal;
    const left = f && d && goal && goal.spare > -.5 ? f.due - d.time : 9, want = got ? 1 : f?.mode === 'chase' && (left < .42 || f.gap < 1.5) ? 1 : 0; this.reach += clamp(want - this.reach, -dt / .35, dt / .28); const k = ease(this.reach), held = got ? now - (this.caughtAt ??= now) : (this.caughtAt = undefined, 0);
    const ball = got ? V(x + Math.sin(yaw) * .34, lerp(f.low ?? 1, 1.18, ease(held / .5)), z + Math.cos(yaw) * .34) : f && f.gap < 2 ? V(d.ball.p[0], d.ball.p[1], d.ball.p[2]) : goal ? V(goal.p[0], goal.y, goal.p[1]) : V(x, 1, z); if (!got && f) f.low = clamp(ball[1], .08, 2.2);
    this.squat = clamp(this.squat + (keeper && !(d && (d.live !== null || d.time > .5)) ? dt : -dt) / .4, 0, 1); const low = Math.max(k * clamp(1.05 - ball[1], 0, 1), ease(this.squat) * .82), fx = Math.sin(yaw), fz = Math.cos(yaw), run = clamp(v / 2.4, 0, 1) * (1 - .75 * low);
    const plant = (side, s, ahead) => r.foot(side, x + fz * s * .2 + fx * ahead, 0, z - fx * s * .2 + fz * ahead, yaw + s * .25);
    r.bent = null; r.reset(); r.torso(V(x - fx * .12 * low, r.hip * (.9 - .34 * low), z - fz * .12 * low), yaw, .18 + .4 * low, 0, yaw, .34 + .75 * low - .25 * k * clamp(ball[1] - 1.4, 0, 1), 0, watch);
    for (const [side, s] of SIDES) { r.turn(side + 'Shoulder', r.top); r.carry(r.id[side + 'Arm']); r.hand(side, plus(plus(r.at(side + 'Arm'), V(fx, 0, fz), .3), V(-fz * s * .1, -.38, fx * s * .1)), V(s * .6, -.7, -.3), .3); }
    plant('Left', 1, .16 * low + .04); plant('Right', -1, -.2 * low - .04);
    this.run += v * dt * STRIDE; if (run > 0) r.clip('run', this.run, run, x, z, yaw);
    const thrown = f?.threw !== undefined && d ? d.time - f.threw : 9;
    if (glad > 0) r.clip('cheer', glad, ease(glad / .4), x, z, yaw);
    else if (thrown < .45) { const a = lerp(-.7, 1.9, ease(thrown / .3)); r.forward(); r.top = about(0, 1, 0, yaw).slice(); r.hand('Right', plus(r.at('RightArm'), unit(V(fx * Math.sin(a) - fz * .2, Math.cos(a), fz * Math.sin(a) + fx * .2)), .52), V(-.7, .1, -.6), .3); }
    else if (k > 0) {       // hands to the ball, palms either side of it
      r.forward(); const top = r.get(r.wq, r.id.Spine2); r.top = top.slice(); const rest = r.get(r.bq, r.id.Spine2), t = spin(top, spin([-rest[0], -rest[1], -rest[2], rest[3]], V(0, 0, 1))); r.top = [0, Math.sin(Math.atan2(t[0], t[2]) / 2), 0, Math.cos(Math.atan2(t[0], t[2]) / 2)];
      for (const [side, s] of SIDES) { if (one && side === 'Left') continue; const wrist = r.at(side + 'Hand'), aim = plus(plus(ball, V(fz * s, 0, -fx * s), .05), unit(plus(ball, r.at(side + 'Arm'), -1)), -.1), way = unit(plus(ball, r.at(side + 'Arm'), -1)); r.hand(side, mix(wrist, aim, k), V(s * .7, -.6, -.2), .45, way, V(-fz * s * .8, ball[1] > 1.3 ? -.1 : .5, fx * s * .8)); }
    }
    r.from(1 - ease(age / .28)); r.finish();
  }
}

// Umpire. Stands behind the far stumps and signals the result.
export class Umpire {
  constructor(info, buffer, texture, quality) { this.rig = new Rig(info, buffer, texture, {quality}); this.k = 0; this.sign = null; this.skip = 0; }
  update(now, dt, sign) {
    const r = this.rig; if (sign) this.sign = sign; const was = this.k; this.k = clamp(this.k + (sign ? dt : -dt) / .35, 0, 1);
    if (!this.k && !was && this.skip++ % 3) return;       // he only breathes, so a third of the frames is plenty
    r.reset(); r.clip('idle', now + 1.3, 1, -.45, -22, 0); r.forward(); r.top = [0, 0, 0, 1]; r.bent = null;
    if (this.k) {
      const k = ease(this.k), wave = Math.sin(now * 7), arm = (side, x, y, z, fingers, curl) => { const s = side === 'Left' ? 1 : -1; const from = r.at(side + "Arm"), rest = r.at(side + 'Hand'); r.hand(side, mix(rest, plus(from, unit(V(x, y, z)), .53), k), V(s * .6, -.6, -.4), curl, fingers, V(0, 0, 1)); };
      if (this.sign === 'six') { arm('Left', .18, 1, .08, V(.02, 1, 0), .1); arm('Right', -.18, 1, .08, V(-.02, 1, 0), .1); }
      else if (this.sign === 'four') arm('Right', -.35 + wave * .8, -.02, .8, V(wave * .8, .05, .7), .1);
      else if (this.sign === 'noball') arm('Right', -1, .02, .05, V(-1, 0, 0), .1);
      else if (this.sign === 'bye') arm('Right', -.12, 1, .1, V(0, 1, 0), .05);
      else if (this.sign === 'wide') { arm('Left', 1, .02, .05, V(1, 0, 0), .1); arm('Right', -1, .02, .05, V(-1, 0, 0), .1); }
      else if (this.sign === 'out') { arm('Right', -.1, .95, .4, V(0, 1, 0), 1); for (let i = 1; i < 4; i++) { const b = r.id['RightHandIndex' + i]; r.put(r.lq, b, r.get(r.rq, b)); } }
    }
    r.finish();
  }
}
