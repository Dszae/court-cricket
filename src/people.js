// The batter, the bowler and the umpire. Poses are solved from where bat, hands and feet must be; running and resting are motion capture.
import * as THREE from 'three';
import {lit, surface, sheet, GRAIN} from './scene.js';
import {Rig, PLAIN, V, clamp, lerp, ease, plus, mix, cross, dot, far, unit, spin, axes, blend, track, mul, about, SIDES, PACE} from './rig.js';
import {batAt, RELEASE, LIFT} from './physics.js';
import {SWING} from './config.js';

const HALF = Math.PI / 2;

const RUBBER = surface(32, (u, v) => { const k = Math.abs(((v * 2 + Math.abs(u * 2 - 1) * .5) % 1) * 2 - 1); return .25 + .75 * Math.min(1, k * 1.7); }, {bump: 1.5, repeat: [2, 11], low: .55});       // a grip with rubber chevrons
// One slice of the blade, h metres below the hands: half its width, the thickness of its edges, and how far the spine stands out behind.
function slice(h) {
  const shoulder = ease((h - .118) / .05), toe = ease((h - .69) / .03), swell = ease((h - .2) / .33) * (1 - .55 * ease((h - .58) / .13));
  return [lerp(.0165, .054, shoulder) - .012 * toe * toe, lerp(.016, .011 + .014 * swell, shoulder) * (1 - .25 * toe), lerp(.0165, .016 + .022 * swell, shoulder) * (1 - .3 * toe)];
}
// A pressed face with a slight crown, thick edges, a hollowed back up to the spine, splice, chevron grip and labels. The origin is between the hands and the blade hangs down -y.
export function makeBat({willow, sticker}) {
  const bat = new THREE.Group(), TOP = .118, END = .72, wood = lit(new THREE.MeshStandardMaterial({roughness: .52, map: willow, normalMap: GRAIN.normalMap, normalScale: new THREE.Vector2(.5, .5)})), add = (g, m) => { const o = new THREE.Mesh(g, m); bat.add(o); return o; };
  const face = (x, w) => .0145 + .0022 * (1 - (x / w) ** 2), edge = [[-1, 0], [-.6, 0], [0, 0], [.6, 0], [1, 0], [1.02, .25], [1.02, .75], [1, 1], [.72, 2], [.45, 2], [.2, 2], [.05, 2], [-.05, 2], [-.2, 2], [-.45, 2], [-.72, 2], [-1, 1], [-1.02, .75], [-1.02, .25], [-1, 0]];
  // side: 0 on the face, up to 1 down the edge, 2 on the back.
  const at = (u, v) => { const k = Math.min(edge.length - 1, Math.round(u * (edge.length - 1))), [x, side] = edge[k], end = v > .985, h = lerp(TOP, END, v), [w, e, s] = slice(h), q = end ? .75 : 1, back = face(1, 1) - e; return [x * w * q, -h, side < 1.01 ? face(clamp(x, -1, 1), 1) - (side <= 0 ? 0 : side * e) - (end ? .002 : 0) : back - s * (1 - Math.abs(x)) ** 1.55]; };
  add(sheet(edge.length - 1, 30, at, (u, v) => { const x = at(u, v)[0]; return [.5 + x / .11, (lerp(TOP, END, v) - TOP) / (END - TOP)]; }), wood);
  const [w, e, s] = slice(END), foot = new THREE.Shape(edge.map(([x, side]) => new THREE.Vector2(x * w * .75, -(side < 1.01 ? face(x, 1) - side * e : face(1, 1) - e - s * (1 - Math.abs(x)) ** 1.55)))), toe = add(new THREE.ShapeGeometry(foot).rotateX(HALF), wood); toe.position.y = -END;
  const cane = add(new THREE.CylinderGeometry(.0148, .0165, .05, 14).scale(1, 1, 1.12), lit(new THREE.MeshStandardMaterial({color: '#b98d52', roughness: .6}))); cane.position.y = -.112;
  const grip = add(new THREE.LatheGeometry([[0, .163], [.012, .163], [.0178, .158], [.0186, .15], [.0174, .142], [.0172, .02], [.0176, -.085], [.0186, -.094], [.0172, -.099], [.0155, -.1]].map(p => new THREE.Vector2(...p)).reverse(), 18).scale(.96, 1, 1.1), lit(new THREE.MeshStandardMaterial({roughness: .86, normalMap: RUBBER.normalMap, map: RUBBER.map})));
  // Labels on the face and down the spine: the sticker in one colour, its letters in the other.
  const skin = (y0, y1, half, lift) => (u, v) => { const h = lerp(y0, y1, v), x = (u - .5) * 2 * half; return [x, -h, face(x, slice(h)[0]) + lift]; }, vinyl = o => lit(new THREE.MeshStandardMaterial({roughness: .32, ...o})), base = vinyl({}), print = vinyl({alphaMap: sticker, alphaTest: .5});
  for (const [m, lift] of [[base, .0006], [print, .001]]) add(sheet(6, 4, skin(.21, .445, .044, lift)), m);
  bat.paint = c => { wood.color.set(c.wood).lerp(new THREE.Color('#ffffff'), .12); grip.material.color.set(c.grip).lerp(new THREE.Color('#ffffff'), .06); base.color.set(c.label); print.color.set(c.band); }; return bat;
}

// Pads, helmet and gloves, joined onto the body so they cost nothing extra to draw.
export const GEAR = {pad: 0xe3dfd2, strap: 0x10305c, helmet: 0x10305d, steel: 0xaab0b6, glove: 0xe6e3d9, lining: 0x16181c, back: 0xb9b3a2};
export function gear(rig) {
  const parts = [], shine = {[GEAR.pad]: .12, [GEAR.strap]: .1, [GEAR.helmet]: .5, [GEAR.steel]: .7, [GEAR.glove]: .28, [GEAR.lining]: .05, [GEAR.back]: .05}, add = (bone, geometry, color, x, y, z, rx = 0, ry = 0, rz = 0, s = [1, 1, 1]) => { geometry.scale(...s); geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); parts.push({bone, geometry, color, gloss: shine[color]}); };
  for (const [side] of SIDES) {
    const knee = rig.restAt(side + 'Leg'), foot = rig.restAt(side + 'Foot');
    pad(side, foot, knee, add);
    glove(rig, side, add);
  }
  helmet(rig, add); return parts;
}
// A batting pad: seven canes up the shin, three bolsters over the knee, a flap above it, and straps round the calf. Every piece is closed at the back, so its thickness shows.
// Heights are shares of the shin, from the ankle (0) to the knee (1). Angles go round the leg from the front.
function pad(side, foot, knee, add) {
  const tall = knee[1] - foot[1], out = side === 'Left' ? 1 : -1, IN = .1, at = (a, h, r) => { const top = Math.max(0, h - 1.1), low = ease((.16 - h) / .2); return [lerp(foot[0], knee[0], h) + Math.sin(a) * r, foot[1] + h * tall - .012 * top * a * a, lerp(foot[2], knee[2], Math.min(h, 1)) + .008 + Math.cos(a) * r + .05 * top + .022 * low * Math.max(0, Math.cos(a))]; };
  // wide: half the angle it covers at v. lift: how far the stuffing stands out at (x from -1 to 1, v). Creases are darker, as no light gets into them.
  const quilt = (nu, nv, h0, h1, wide, lift, most, color = GEAR.pad) => {
    const spot = (u, v, r) => { const x = u * 2 - 1; return at(x * wide(v) + .06 * out, lerp(h0, h1, v), r); }, edge = (x, v) => Math.sqrt(Math.min(1, (1 - Math.abs(x)) * 14)) * Math.sqrt(Math.min(1, v * (h1 - h0) * 30, (1 - v) * (h1 - h0) * 30)), g = sheet(nu, nv, (u, v) => { const x = u * 2 - 1; return spot(u, v, IN + edge(x, v) * (.011 + lift(x, v))); }), tint = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) tint.push(.62 + .38 * Math.min(1, lift(i / nu * 2 - 1, j / nv) / most * 1.5)); g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 1));
    add(side + 'Leg', g, color, 0, 0, 0); add(side + 'Leg', sheet(10, 4, (u, v) => spot(1 - u, v, IN)), GEAR.back, 0, 0, 0);
  };
  const cane = (x, n, d) => d * Math.abs(Math.sin((x + 1) / 2 * n * Math.PI)) ** .55;
  quilt(63, 14, -.03, .87, v => lerp(1.02, 1.36, ease(v * 1.5)), x => cane(x, 7, .0135), .0135);
  for (let i = 0; i < 3; i++) quilt(18, 8, .85 + i * .108, .965 + i * .108, () => 1.4 - .03 * i, (x, v) => .025 * Math.sqrt(Math.sin(clamp(v, .001, .999) * Math.PI)), .02);
  quilt(45, 10, 1.16, 1.52, v => 1.2 * Math.sqrt(1 - .62 * Math.max(0, v * 1.5 - .5) ** 3), x => cane(x, 5, .0105), .0105);
  // Straps: each comes out from under one edge, goes round the back of the calf and is pressed down on the outside.
  for (const h of [.27, .52, .77]) {
    const band = (a0, a1, r, half, color) => add(side + 'Leg', sheet(20, 2, (u, v) => { const a = lerp(a0, a1, u); return at(a, h + (v - .5) * 2 * half / tall, r + .0015 * (1 - (v * 2 - 1) ** 2) + .016 * Math.max(0, -Math.cos(a))); }), color, 0, 0, 0);
    band(1.05, Math.PI * 2 - 1.05, IN - .003, .018, GEAR.pad); band(out > 0 ? 1.5 : Math.PI * 2 - 2.2, out > 0 ? 2.2 : Math.PI * 2 - 1.5, IN + .0005, .0205, GEAR.strap);
  }
}
const wire = (points, r, n = 14) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), n, r, 5);
// Shell cut high over the face and low over ears and neck, a curved peak, dark lining and a steel grille.
function helmet(rig, add) {
  const l = rig.restAt('LeftEye'), r = rig.restAt('RightEye'), x = (l[0] + r[0]) / 2, y = l[1] + .034, z = l[2] - .068, A = Math.PI * 2, [W, H, D] = [.106, .112, .122];
  const low = a => { const f = Math.cos(a); return 1.5 + .82 * ease((.52 - f) / .5) - .1 * ease((-.35 - f) / .5); }, shell = (k, turn, h) => (u, v) => { const a = u * A, t = v * low(a), s = Math.sin(t), rib = v < .97 ? 1 + .012 * Math.max(0, Math.cos(a * 6)) ** 6 * Math.sin(Math.min(1, v * 1.4) * Math.PI) : 1.02; return [Math.sin(a) * s * W * k * rib, Math.cos(t) * H * k * rib + h, Math.cos(a) * s * D * k * rib]; };
  add('Head', sheet(36, 14, shell(1, 0, 0)), GEAR.helmet, x, y, z); add('Head', sheet(24, 6, (u, v) => shell(.955, 0, 0)(u, .45 + v * .54)), GEAR.lining, x, y, z);
  for (const [k, under] of [[0, 0], [1, 1]]) add('Head', sheet(18, 4, (u, v) => { const a = (u - .5) * 2.3 * (under ? -1 : 1), out = v * .052 * Math.max(0, Math.cos(a * 1.36)) ** .55, t = low(a) - .03, s = Math.sin(t); return [Math.sin(a) * (s * W + out * .8), Math.cos(t) * H - v * v * .012 - k * .0035 + .003, Math.cos(a) * s * D + out * Math.cos(a * .5)]; }), GEAR.helmet, x, y, z);
  for (let i = 0; i < 5; i++) { const h = -.050 - i * .0185, wide = .1 - i * .0025, far_ = .137 - Math.abs(i - 1.5) * .003; add('Head', wire([[-wide, h + .012, .01], [-wide * .93, h + .003, .065], [-wide * .5, h, far_ - .012], [0, h, far_], [wide * .5, h, far_ - .012], [wide * .93, h + .003, .065], [wide, h + .012, .01]], .0021, 20), GEAR.steel, x, y, z); }
  for (const s of [-1, 1]) { add('Head', wire([[s * .1, -.036, .01], [s * .099, -.075, .012], [s * .092, -.113, .016]], .0026, 6), GEAR.steel, x, y, z); add('Head', wire([[s * .046, -.048, .127], [s * .045, -.09, .127], [s * .043, -.126, .122]], .0021, 6), GEAR.steel, x, y, z); add('Head', new THREE.CylinderGeometry(.007, .007, .004, 10), GEAR.steel, x + s * .1, y - .036, z + .012, 0, 0, HALF); }
}
// Padded rolls along each finger, a stitched back and a towelling cuff, all moving with the bones inside.
function glove(rig, side, add) {
  const up = new THREE.Vector3(0, 1, 0), roll = (bone, a, b, r, lift, color, flat = 1) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = d.length(), g = new THREE.CapsuleGeometry(r, Math.max(.001, n - r * .7), 2, 7), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())); add(bone, g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + lift, (a[2] + b[2]) / 2, e.x, e.y, e.z, [1, 1, flat]); };
  const at = n => rig.restAt(side + 'Hand' + n), wrist = rig.restAt(side + 'Hand'), knuckles = [];
  for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) { const r = f === 'Pinky' ? .0108 : .0122; knuckles.push(at(f + 1)); for (let i = 1; i < 4; i++) roll(`${side}Hand${f}${i}`, at(f + i), at(f + (i + 1)), r, .0045, GEAR.glove); }
  for (let i = 1; i < 4; i++) roll(`${side}HandThumb${i}`, at('Thumb' + i), at('Thumb' + (i + 1)), .0135, .002, GEAR.glove);
  for (const k of knuckles) roll(side + 'Hand', mix(wrist, k, .3), mix(wrist, k, .92), .0135, .011, GEAR.glove);
  roll(side + 'Hand', plus(knuckles[0], V(0, .012, .008)), plus(knuckles[3], V(0, .012, -.008)), .009, .003, GEAR.strap);
  const d = unit(plus(at('Middle1'), wrist, -1)), turn = Math.atan2(-d[0], d[1]); for (const [k, r, w, c] of [[-.034, .042, .05, GEAR.glove], [-.004, .0445, .018, GEAR.strap]]) add(side + 'Hand', new THREE.CylinderGeometry(r, r * .97, w, 14, 1, true), c, wrist[0] + d[0] * k, wrist[1] + d[1] * k, wrist[2], 0, 0, turn, [.84, 1, 1]);
}
// Bare hands become gloves: a little thicker and white.
function gloves(rig) {
  const {view, rows, stride: W} = rig, names = Object.entries(rig.id).filter(([n]) => /Hand/.test(n)).map(([, i]) => i);
  const hand = new Set(), done = new Set(), ix = rig.mesh.geometry.index, a = ix.array;
  for (let i = 0; i < rig.body0; i++) {
    const o = i * W; let top = 0; for (let k = 1; k < 4; k++) if (rows[o + 32 + k] > rows[o + 32 + top]) top = k;
    if (rows[o + 27] === 1 && names.includes(rows[o + 28 + top])) hand.add(i);
  }
  for (const i of hand) done.add(i); for (let i = 0; i < ix.count; i += 3) if (a[i] < rig.body0 && !(hand.has(a[i]) && hand.has(a[i + 1]) && hand.has(a[i + 2]))) for (let k = 0; k < 3; k++) done.delete(a[i + k]);       // the ring at the wrist stays skin
  for (const i of done) {
    const o = i * W;
    for (let k = 0; k < 3; k++) view.setFloat32(o + k * 4, view.getFloat32(o + k * 4, true) + view.getInt8(o + 20 + k) / 127 * .0045, true);
    view.setFloat32(o + 12, PLAIN[0], true); view.setFloat32(o + 16, PLAIN[1], true); rows[o + 24] = GEAR.glove >> 16; rows[o + 25] = GEAR.glove >> 8 & 255; rows[o + 26] = GEAR.glove & 255; rows[o + 27] = 50;
  }
  for (let i = 0; i < ix.count; i += 3) { const n = done.has(a[i]) + done.has(a[i + 1]) + done.has(a[i + 2]); if (n && n < 3) a[i + 1] = a[i + 2] = a[i]; }       // where glove meets wrist the picture would smear; the cuff covers it
}

const frame = (down, face) => { const d = unit(down), f = unit(plus(face, d, -dot(face, d))); return axes(cross(f, d), V(-d[0], -d[1], -d[2]), f); };
const fixed = a => a.slice();
const GRIP = {top: -.07, bottom: .03, slant: 1.2, give: .45, most: .75, el: [.3, -.15, .65], er: [-.6, -.5, -.1]};       // where each hand holds, metres down the handle from its middle, and how far the fingers point down it. give and most: how much of the bend the hand takes off the wrist, and the most a wrist bends
const STANCE = {hands: [-.17, .72, -1.12], q: fixed(frame([.2, -.9, .42], [.12, 0, -1]))}, TURN = {hands: [-.17, .95, -.84], q: fixed(frame([.12, -.1, .98], [.25, -.7, -.1]))}, HIGH = {hands: LIFT.hands, q: fixed(frame(LIFT.down, LIFT.face))};
// How far hips and chest open in each kind of shot, how much he leans, and where the feet go.
const STYLE = {
  drive: {hips: .75, chest: 1.15, lean: .3, up: .06, roll: -.17, gap: .3}, leg: {hips: 1.75, chest: 2.3, lean: .24, up: .1, roll: .05, gap: .4}, off: {hips: .05, chest: .55, lean: .3, up: .2, roll: .06, gap: .42}, block: {hips: .15, chest: .2, lean: .46, up: .4, roll: -.16, gap: .2},
};
// Colours each body was packed with, and the kit that replaces them. skin tints face and arms.
const WORN = {
  batter: {shirt: [0x11376a], side: [], legs: [0x192e51, GEAR.helmet], dark: [GEAR.strap], trim: [0xf2c230]}, bowler: {shirt: [0xa7222a], side: [], legs: [0x7c1920], dark: [], trim: [0xf4f4f0]}, umpire: {shirt: [0xf3f3ef], side: [], legs: [0x1c2025], dark: [], trim: [0xf4f4f0]},
};
const shade = c => (c >> 16) * .88 << 16 | (c >> 8 & 255) * .88 << 8 | (c & 255) * .88;
export function dress(rig, body, kit, skin = 0xffffff) {
  const key = [kit.name, skin].join(); if (rig.wears === key) return; rig.wears = key; const to = {...kit, dark: shade(kit.legs)}, changes = {[0xffffff]: skin}; for (const [part, from] of Object.entries(WORN[body])) for (const c of from) changes[c] = to[part]; rig.paint(changes);
}
// Between balls a figure jumps to its mark behind a camera cut. During play it flows from one state to the next.
function enter(who, state, now) { if (who.state !== state) { if (who.state) { who.rig.keep(); who.since = now; } else who.since = -99; who.state = state; } return now - who.since; }
// Hand to the fingers' roots, for holding things.
const fist = (r, side) => mix(r.at(side + 'Hand'), r.at(side + 'HandMiddle1'), .85);

export class Batter {
  constructor(info, buffer, maps, quality) { this.rig = new Rig(info, buffer, maps, {dress: gear, quality}); gloves(this.rig); this.bat = makeBat(maps[2]); this.lift = 0; this.state = null; this.press = 0; this.since = 0; this.hands = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.step = [0, 0, 0]; }
  // Away from the crease, bat in the right hand. mood: 'raise' lifts the bat to the crowd, 'down' drops the head.
  away(now, dt, {x, z, yaw, v = 0, mood = 'run', watch}) {
    const r = this.rig; r.now = now; r.gaze = watch && mood === 'run' ? watch : null; const age = enter(this, mood, now), first = age < .28; if (age < dt * 1.5) { this.from ??= {p: this.bat.position.clone(), q: this.bat.quaternion.clone()}; this.from.p.copy(this.bat.position); this.from.q.copy(this.bat.quaternion); }
    this.lift = 0; r.bent = null; r.reset(); r.clip('idle', now, 1, x, z, yaw); r.gait(v, x, z, yaw, dt);
    r.lean(v, yaw, dt); r.tread(dt); const fx = Math.sin(yaw), fz = Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw); r.top = about(0, 1, 0, yaw).slice(); let down = unit(V(fx * .55 - sx * .2, -.85, fz * .55 - sz * .2)); const shoulder = r.at('RightArm');
    if (mood === 'raise') { const k = ease(age / .5), wave = Math.sin(now * 2.2) * .06; r.hand('Right', mix(r.at('RightHand'), plus(shoulder, unit(V(-sx * .35 + fx * .25, 1, -sz * .35 + fz * .25)), .5 + wave), k), V(-.7, -.5, -.3), .95); down = unit(mix(down, V(-sx * .12, 1, -sz * .12), k)); }
    else { r.curl('Right', .95); if (mood === 'down') { const i = r.id.Neck; r.put(r.lq, i, mul(r.get(r.lq, i), about(1, 0, 0, .55 * ease(age / .5)))); } }
    if (watch && mood === 'run' && v < .5) { const i = r.id.Neck, e = r.at('Head'); let a = Math.atan2(watch[0] - e[0], watch[2] - e[2]) - yaw; a = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1, 1); r.put(r.lq, i, mul(r.get(r.lq, i), about(0, 1, 0, a))); }
    r.from(1 - ease(age / .28)); r.finish(); const grip = plus(fist(r, 'Right'), down, .03), q = frame(down, V(fx, .2, fz)), b = this.bat; b.position.set(grip[0], grip[1], grip[2]); b.quaternion.set(q[0], q[1], q[2], q[3]);
    if (first && this.from) { const k = ease(age / .28); b.quaternion.slerpQuaternions(this.from.q, b.quaternion.clone(), k); }
  }
  update(now, dt, {ready, delivery: d, watch}) {
    enter(this, 'bat', now); const out = d?.charge ? d.out() : 0, tread = Math.abs(Math.sin(out * 3.9)) * .1;
    const r = this.rig; r.now = now; r.gaze = watch; r.settle(); const plan = d?.plan, s = plan ? d.moment() : null, tap = Math.max(0, Math.sin(now * 3.1)) ** 8 * (ready ? 0 : 1); this.lift = clamp(this.lift + (ready ? dt : -dt) / .42, 0, 1);
    const k = ease(this.lift), half = clamp(k * 2, 0, 1), rest = clamp(k * 2 - 1, 0, 1);
    let hands = k < .5 ? mix(STANCE.hands, TURN.hands, half) : mix(TURN.hands, HIGH.hands, rest), q = k < .5 ? blend(STANCE.q, TURN.q, half) : blend(TURN.q, HIGH.q, rest); hands[1] += tap * .035; hands[2] -= out;
    let open = 0, chest = 0, stride = 0, done = 0, near = 0, wound = k, style = STYLE.drive, contact = hands;
    if (s !== null) {
      const L = plan.lead, F = SWING.follow, b = batAt(plan, clamp(s, -L, F)), join = ease((s + L) / .05); done = ease((s - F - .7) / .75);
      style = STYLE[plan.pose]; contact = batAt(plan, 0).hands;
      hands = mix(mix(hands, b.hands, join), V(STANCE.hands[0], STANCE.hands[1], STANCE.hands[2] - out), done); q = blend(blend(q, frame(b.down, b.face), join), STANCE.q, done);
      stride = ease((s + L) / (L * .92)) * (1 - done); open = ease((s + L) / (L + F * .35)) * (1 - done); chest = ease((s + L * .8) / (L * .8 + F * .75)) * (1 - done);       // the hips go first and the chest follows them
      wound = k * (1 - ease((s + L * .6) / L) * (1 - done)); near = ease((s - .02) / F) * (1 - done);
    }
    this.hands[0] = hands[0]; this.hands[1] = hands[1]; this.hands[2] = hands[2]; this.q[0] = q[0]; this.q[1] = q[1]; this.q[2] = q[2]; this.q[3] = q[3];
    // Body: coil with the backlift, stride to the ball, then unwind.
    const coil = k * (1 - stride), hipYaw = HALF + .12 + style.hips * open - .05 * coil, yaw = HALF + .24 + style.chest * chest - .42 * wound, at = HALF + .24 + style.chest * .45;
    const lean = lerp(lerp(.36, .3, k), lerp(style.lean, style.up, near), stride), roll = style.roll * stride * (1 - near * .7), cx = contact[0] - Math.sin(at) * style.gap, cz = contact[2] - Math.cos(at) * style.gap;
    const sway = Math.sin(now * .83 + 1) * .7 + Math.sin(now * 1.37) * .3, calm = (1 - stride) * (1 - k * .5);       // he shifts his weight from foot to foot while he waits
    let hx = lerp(-.56 + sway * .006 * calm, cx, stride), hz = lerp(-1.0 + .05 * coil + sway * .022 * calm - out, cz, stride), hy = r.hip * lerp(lerp(.9, .885, k), style === STYLE.block ? .84 : .87 + .06 * near, stride);
    const tall = clamp((contact[1] - .95) * 1.6, 0, 1) * stride; hy = lerp(hy, r.hip * .97, tall); const bend = lerp(lean, .1, tall * (1 - near));       // up on his toes for a high ball
    const grip = V(hands[0], hands[1], hands[2]), down = spin(q, V(0, -1, 0)), face = spin(q, V(0, 0, 1)), over = spin(q, V(-1, 0, 0));
    // The coaching-book grip: the V of thumb and first finger on both hands runs down the back of the bat, between its spine and outside edge. So the thumbs are nearer the blade,
    // the back of the top hand looks towards mid-off and the palm of the bottom hand faces the same way. The handle lies slantwise across the fingers.
    const round = unit(plus(face, over, -1)), fingers = unit(plus(round, down, GRIP.slant)), palm = unit(plus(over, face));
    const hold = (along, s, arm) => {       // the wrist's place, the way the fingers point and the way the palm faces, for a forearm coming along arm
      const way = unit(mix(fingers, arm, Math.max(GRIP.give, 1 - GRIP.most / Math.acos(clamp(dot(fingers, arm), -1, .999))))), flat = unit(plus(palm, way, -dot(palm, way))); return [plus(plus(plus(grip, down, along), way, -.082), flat, -s * .034), way, V(flat[0] * s, flat[1] * s, flat[2] * s)];
    };
    // Both hands stay on the handle: if an arm is too short the whole body goes with it.
    for (let i = 0; i < 3; i++) {
      r.torso(V(hx, hy, hz), hipYaw, .1 + bend * .35, roll * .3, yaw, bend, roll, i === 2 ? watch : null); if (i === 2) break;
      const reach = (r.arm[0] + r.arm[1]) * .965; let mx = 0, my = 0, mz = 0;
      for (const [side] of SIDES) { r.turn(side + 'Shoulder', r.top); r.carry(r.id[side + 'Arm']); const a = r.at(side + 'Arm'), top = side === 'Left', [t] = hold(top ? GRIP.top : GRIP.bottom, top ? -1 : 1, unit(plus(grip, a, -1))), over = far(a, t) - reach; if (over > 0) { const u = unit(plus(t, a, -1)); mx += u[0] * over; my += u[1] * over * .5; mz += u[2] * over; } }
      hx += mx; hy = Math.min(r.hip * .97, hy + my); hz += mz;
    }
    const high = coil + (s !== null ? near : 0);
    for (const [side, s, along, elbow] of [['Left', -1, GRIP.top, V(lerp(GRIP.el[0], .75, high), lerp(GRIP.el[1], .35, clamp(coil + open * 1.2, 0, 1)), GRIP.el[2])], ['Right', 1, GRIP.bottom, V(GRIP.er[0], lerp(GRIP.er[1], -.45, high), GRIP.er[2])]]) {
      const first = hold(along, s, unit(plus(grip, r.at(side + 'Arm'), -1))); r.hand(side, first[0], elbow, 1, first[1], first[2]);       // once to see where the forearm comes from, then the hand turns part of the way into line with it
      const [at, way, flat] = hold(along, s, unit(plus(r.at(side + 'Hand'), r.at(side + 'ForeArm'), -1))); r.hand(side, at, elbow, 1, way, flat);
    }
    this.press = clamp(this.press + (d && s === null && !d.result && d.time > .03 ? dt : -dt) / .16, 0, 1); const press = ease(this.press) * (1 - stride) * (1 - ease(out / .2));       // as the ball is let go his front heel comes up, ready to step
    const lift = Math.sin(Math.PI * clamp(stride, 0, 1)) * (s !== null && s < .02 ? .09 : 0), flatOff = style === STYLE.off, leg = style === STYLE.leg, k1 = flatOff ? 0 : stride, k2 = flatOff || leg ? stride : 0;
    r.foot('Left', lerp(-.57, leg ? cx - .26 : cx - .02, k1), lift * (k1 ? 1 : 0) + tread * (1 - k1), lerp(-1.24 - out, leg ? cz - .2 : cz - .36, k1), HALF + .22 + (leg ? 1.2 : .6) * k1, .4 * press - lift * 2);
    r.foot('Right', lerp(-.57, flatOff ? cx + .04 : cx + .1, k2), (k2 ? lift * .7 : 0) + (.1 - tread) * (1 - k2) * (out > .05 && out < 1.15 ? 1 : 0), lerp(-.76 - out, flatOff ? cz + .24 : cz + .27, k2), HALF - .06 + (leg ? .9 : .55) * open, .75 * ease(open * 1.3) * (flatOff ? 0 : leg ? .3 : 1));
    r.finish(); this.bat.position.set(grip[0], grip[1], grip[2]); this.bat.quaternion.set(q[0], q[1], q[2], q[3]);
  }
}

// Bowler. t is time from the moment the ball leaves his hand.
export const RUNUP = 1.75;       // short, the court ends just behind him
const SPEED = 5.6, LANE = RELEASE[0] + .3, C = RELEASE[2], LEAP = .42, MARK = C - 1.92 - (RUNUP - LEAP) * SPEED / 2;
// The action, z from the release point. He leaps off the left foot at -.33, the back foot lands at -.25 and the front one at -.08. Then the front knee braces, the hips turn, the chest follows and the arm comes over last.
const HIPS = [[-.42, [0, 1, -1.92]], [-.33, [0, 1.01, -1.47]], [-.27, [0, 1, -1.18]], [-.17, [0, .93, -.78]], [-.08, [0, .9, -.46]], [0, [-.02, .96, -.2]], [.12, [-.05, .95, .14]], [.28, [-.05, .92, .6]], [.5, [-.03, .93, 1.18]], [.75, [0, .95, 1.72]], [1.1, [0, .97, 2.05]]];
const ARM = [[-.42, -.9], [-.3, -.1], [-.17, .95], [-.08, 1.85], [0, 3.22], [.07, 4.5], [.16, 5.5], [.32, 6.1], [.8, 6.25]], SPREAD = [[-.42, .15], [-.1, .16], [0, .02], [.1, -.25], [.25, -.75], [.8, -.1]], REACH = [[-.42, .62], [-.26, .8], [-.14, .985], [.12, .985], [.3, .8], [.8, .72]];
const CHEST = [[-.42, -.2], [-.25, -1.15], [-.1, -1.05], [0, 0], [.13, .85], [.4, .5], [1, 0]], PITCH = [[-.42, .05], [-.25, -.16], [-.08, -.02], [0, .24], [.16, .9], [.4, .6], [.8, .15], [1.1, .05]], ROLL = [[-.42, 0], [-.12, .1], [0, .2], [.2, .1], [.6, 0]], HIPYAW = [[-.42, -.1], [-.25, -.95], [-.17, -.8], [-.07, -.2], [.03, .35], [.5, .1], [1, 0]];
const FOOTR = [[-.42, [-.1, .42, -2.3]], [-.33, [-.06, .3, -1.5]], [-.25, [-.02, 0, -1.08]], [-.1, [-.02, 0, -1.08]], [.01, [-.03, .03, -.92]], [.12, [-.08, .36, -.35]], [.22, [-.09, .22, .5]], [.29, [-.08, 0, .92]], [.5, [-.08, 0, .95]], [.66, [-.1, .12, 1.4]], [.84, [-.12, 0, 1.97]], [1.1, [-.12, 0, 1.97]]];
const FOOTL = [[-.42, [.1, 0, -1.7]], [-.34, [.1, 0, -1.7]], [-.2, [.1, .42, -.75]], [-.12, [.06, .2, -.12]], [-.08, [.03, 0, .04]], [.2, [.03, 0, .05]], [.34, [.08, .3, .55]], [.48, [.12, .1, 1.45]], [.56, [.12, 0, 1.6]], [.8, [.12, 0, 1.62]], [.92, [.13, .06, 1.85]], [1.02, [.14, 0, 2.05]]];
const YAWL = [[-.42, 0], [-.1, -.15], [.5, 0]], TIPL = [[-.42, .1], [-.34, .8], [-.25, .5], [-.12, -.3], [-.05, 0], [.1, 0], [.26, .9], [.4, .2], [.5, -.2], [.58, 0]], YAWR = [[-.42, -.2], [-.25, -1.1], [-.02, -.8], [.28, 0]], TIPR = [[-.42, .5], [-.27, .15], [-.2, 0], [-.12, .25], [0, .95], [.2, .2], [.28, -.15], [.34, 0], [.44, .1], [.56, .8], [.78, -.1], [.88, 0]], LEFT = [[-.42, [.12, .02, .42]], [-.25, [.06, .5, .28]], [-.1, [.14, .32, .5]], [0, [.18, -.25, .3]], [.14, [.3, -.35, -.25]], [.45, [.22, -.42, .1]], [1, [.12, -.5, .08]]];
// An overarm throw, u seconds from the moment the ball leaves. In his own terms: to his left, up, ahead. He turns side-on, steps at the target, and the hips pull the chest and the chest the arm.
const THROW = {
  from: -.34, to: .55, hips: [[-.34, [0, .9, 0]], [-.18, [0, .93, -.08]], [-.07, [0, .9, .12]], [0, [0, .93, .22]], [.2, [0, .9, .32]], [.55, [0, .86, .22]]],
  low: [[-.34, -.2], [-.2, -1], [-.11, -.8], [-.02, .1], [.1, .4], [.55, .1]], chest: [[-.34, -.25], [-.18, -1.3], [-.08, -1.1], [0, .1], [.12, .75], [.55, .1]], pitch: [[-.34, .4], [-.18, -.1], [-.06, 0], [0, .2], [.15, .7], [.55, .34]], roll: [[-.2, 0], [0, .24], [.2, .1], [.5, 0]],
  right: [[-.34, [0, -.3, .33]], [-.23, [-.2, -.32, -.26]], [-.13, [-.28, .08, -.36]], [-.05, [-.3, .3, -.16]], [0, [-.1, .44, .26]], [.08, [.16, .02, .46]], [.2, [.4, -.36, .2]], [.55, [.07, -.29, .33]]], left: [[-.34, [0, -.3, .33]], [-.15, [.06, .12, .48]], [0, [.16, -.16, .2]], [.2, [.24, -.32, -.1]], [.55, [-.07, -.29, .33]]],
  footR: [[-.34, [-.26, 0, -.04]], [-.27, [-.2, .07, -.12]], [-.2, [-.14, 0, -.2]], [.03, [-.14, 0, -.2]], [.16, [-.2, .16, .2]], [.3, [-.24, 0, .42]]], footL: [[-.22, [.24, 0, .04]], [-.15, [.18, .13, .35]], [-.08, [.12, 0, .6]]],
};
export class Bowler {
  constructor(info, buffer, maps, quality, {like, dress: gear_} = {}) { this.rig = new Rig(info, buffer, maps, {quality, like, dress: gear_}); if (gear_) gloves(this.rig); this.state = null; this.feet = {Left: {k: 1}, Right: {k: 1}}; this.standing = false; this.go = 0; this.arm = 0; this.calm = 0; this.squat = 0; this.low = 0; this.reach = 0; this.since = 0; }
  hand() { return mix(this.rig.at('RightHand'), this.rig.at('RightHandMiddle2'), 1.05); }
  palms() { return this.one ? this.hand() : mix(this.hand(), mix(this.rig.at('LeftHand'), this.rig.at('LeftHandMiddle2'), 1.05), .5 * (1 - ease(Math.max(this.calm, this.arm)))); }
  enter(state, now) { return enter(this, state, now); }
  update(now, dt, t, {watch, field, delivery, glad = 0}) {
    const r = this.rig; r.now = now; r.gaze = watch;
    this.arm = 0; if (t < -LEAP) {
      const since = Math.max(0, t + RUNUP), pace = since * SPEED / (RUNUP - LEAP), gone = pace * since / 2, start = ease(pace / 2.2), z = MARK + gone; this.enter(t < -RUNUP ? 'mark' : 'run', now); this.reach = 0; r.reset(); r.clip('idle', now, 1, LANE, z, 0); if (start > 0) r.clip('run', ((gone - (RUNUP - LEAP) * SPEED / 2) / PACE.run + .7) * r.clips.run.length, start, LANE, z, 0);       // timed so that the left foot is down for the leap
      r.lean(pace, 0, dt); r.tread(dt); r.bent = null; r.curl('Right', .55); return r.finish();
    }
    if (t < 1.1 && !(field && field.mode !== 'watch' && field.v > .15)) { r.settle(); const in_ = this.enter('bowl', now); this.standing = false; this.bowl(t, watch); r.from(1 - ease(in_ / .12)); return r.finish(); }
    this.field(now, dt, watch, field, delivery, {glad});
  }
  // Bodies differ in size. How far this one has to shift, spread over the whole action, for his hand to pass through the true release point.
  stretch() { this.miss = [0, 0, 0]; for (let i = 0; i < 4; i++) { this.bowl(0, null); this.rig.forward(); const h = this.hand(); this.miss = this.miss.map((v, a) => v + RELEASE[a] - h[a]); } return this.miss; }
  bowl(t, watch) {
    const r = this.rig, a = track(ARM, t), spread = track(SPREAD, t), pitch = track(PITCH, t), roll = track(ROLL, t), h = track(HIPS, t), at = V(LANE + h[0], r.hip * h[1], C + h[2]);
    const swing = unit(V(-Math.sin(spread) * .9, -Math.cos(a), -Math.sin(a))), palm = V(0, Math.sin(a), -Math.cos(a)), shrug = -.32 * Math.max(0, Math.sin(clamp(a - 1.4, 0, Math.PI))), elbow = V(-.4, -.5, -.7), reach = (r.arm[0] + r.arm[1]) * track(REACH, t), miss = this.miss ??= this.stretch();
    const body = () => { r.torso(at, track(HIPYAW, t), pitch * .35, roll * .4, track(CHEST, t), pitch, roll, watch); r.turn('RightShoulder', mul(r.top, about(0, 0, 1, -shrug))); r.carry(r.id.RightArm); const from = r.at('RightArm'); r.hand('Right', plus(from, swing, reach), elbow, t < 0 ? .6 : .25, swing, palm, shrug); };
    const near = ease((t + LEAP) / LEAP) * (1 - ease(t)); for (let a = 0; a < 3; a++) at[a] += miss[a] * near; body();
    r.turn('LeftShoulder', r.top); r.carry(r.id.LeftArm); r.hand('Left', plus(r.at('LeftArm'), track(LEFT, t)), V(.5, -.7, -.5), .4);
    const L = track(FOOTL, t), R = track(FOOTR, t); r.foot('Left', LANE + L[0], Math.max(0, L[1]), C + L[2], track(YAWL, t), track(TIPL, t)); r.foot('Right', LANE + R[0], Math.max(0, R[1]), C + R[2], track(YAWR, t), track(TIPR, t));
  }
  // Knees bent and hands ready, a run to the ball, then both hands go to it.
  field(now, dt, watch, f, d, {glad = 0, keeper = false} = {}) {
    const r = this.rig; r.now = now; r.gaze = watch; const age = this.enter('field', now), one = this.one = !!f?.oneHand, x = f ? f.p[0] : .55, z = f ? f.p[1] : -16.4, yaw = f ? f.face : 0, v = f ? f.v : 0, got = f?.mode === 'got', goal = f?.goal;
    const left = f && d && goal && goal.spare > -.5 ? f.due - d.time : 9, want = got ? 1 : f?.mode === 'chase' && (left < .42 || f.gap < 1.5) ? 1 : 0; this.reach += clamp(want - this.reach, -dt / .35, dt / .28); this.calm = clamp(this.calm + (d?.result && !glad && f?.mode !== 'chase' ? dt : -dt * 3) / .7, 0, 1); const calm = ease(this.calm), k = ease(this.reach) * (1 - calm), held = got ? now - (this.caughtAt ??= now) : (this.caughtAt = undefined, 0);
    const ball = got ? V(x + Math.sin(yaw) * .34, lerp(f.low ?? 1, 1.18, ease(held / .5)), z + Math.cos(yaw) * .34) : f && f.gap < 2 ? V(d.ball.p[0], d.ball.p[1], d.ball.p[2]) : goal ? V(goal.p[0], goal.y, goal.p[1]) : V(x, 1, z); if (!got && f) f.low = clamp(ball[1], .08, 2.2);
    this.squat = clamp(this.squat + (keeper && !(d && (d.live !== null || d.time > .5)) ? dt : -dt) / .4, 0, 1); const want_ = Math.max(k * clamp(1.05 - ball[1], 0, 1), ease(this.squat) * .82); this.low = clamp(want_, this.low - dt * 4, this.low + dt * 5); const low = this.low, fx = Math.sin(yaw), fz = Math.cos(yaw), stroll = calm * clamp((2.8 - v) / .8, 0, 1), run = clamp(v / 2.4, 0, 1) * (1 - .75 * low) * (1 - stroll) * (keeper && d && d.live === null ? 0 : 1);
    const u = f?.threw !== undefined && d && d.time - f.threw < THROW.to ? d.time - f.threw : f?.windup ?? -9, throwing = u > THROW.from && !glad; this.arm = throwing ? ease((u - THROW.from) / .1) : 0; if (throwing !== !!this.thrown) { this.thrown = throwing; r.keep(); this.turned = now; }
    if (throwing) { this.standing = false; this.hurl(u, x, z, yaw, watch); r.from(1 - ease((now - this.turned) / .14)); return r.finish(); }
    const walks = run > .25 || stroll > .5 && v > .05; this.go = clamp(this.go + (walks ? dt : -dt) / .2, 0, 1); const go = ease(this.go); if (walks) this.standing = false; else this.stance(x, z, yaw, keeper ? 0 : low, dt);
    r.bent = null; r.reset(); r.torso(V(x - fx * .12 * low, r.hip * (.85 - .3 * low), z - fz * .12 * low), yaw, .18 + .4 * low, 0, yaw, .34 + .75 * low - .25 * k * clamp(ball[1] - 1.4, 0, 1), 0, watch);
    for (const [side, s] of SIDES) { r.turn(side + 'Shoulder', r.top); r.carry(r.id[side + 'Arm']); r.hand(side, plus(plus(r.at(side + 'Arm'), V(fx, 0, fz), .33), V(-fz * s * .07, -.29, fx * s * .07)), V(s * .75, -.6, -.3), .3); }
    for (const [side] of SIDES) { const o = this.feet[side]; if (walks) r.foot(side, x + (side === 'Left' ? fz : -fz) * .2, 0, z + (side === 'Left' ? -fx : fx) * .2, yaw); else r.foot(side, o.x, Math.sin(Math.PI * o.k) * .07, o.z, o.yaw, o.k < 1 ? .5 * Math.sin(Math.PI * o.k) : .1 + .25 * low * (side === 'Right' ? 1 : 0)); }
    if (stroll) r.clip('idle', now + r.beat, stroll, x, z, yaw);
    if (go) { r.gait(v, x, z, yaw, dt, go * (1 - .75 * low)); r.lean(v, yaw, dt, go); r.tread(dt); } else r.settle();
    if (glad > 0) r.clip('cheer', glad, ease(glad / .4), x, z, yaw);
    else if (k > 0) {       // hands to the ball, palms either side of it
      r.forward(); const top = r.get(r.wq, r.id.Spine2); r.top = top.slice(); const rest = r.get(r.bq, r.id.Spine2), t = spin(top, spin([-rest[0], -rest[1], -rest[2], rest[3]], V(0, 0, 1))); r.top = [0, Math.sin(Math.atan2(t[0], t[2]) / 2), 0, Math.cos(Math.atan2(t[0], t[2]) / 2)];
      for (const [side, s] of SIDES) { if (one && side === 'Left') continue; const wrist = r.at(side + 'Hand'), aim = plus(plus(ball, V(fz * s, 0, -fx * s), .05), unit(plus(ball, r.at(side + 'Arm'), -1)), -.1), way = unit(plus(ball, r.at(side + 'Arm'), -1)); r.hand(side, mix(wrist, aim, k), V(s * .7, -.6, -.2), .45, way, V(-fz * s * .8, ball[1] > 1.3 ? -.1 : .5, fx * s * .8)); }
    }
    r.from(1 - ease(Math.min(age, now - (this.turned ?? -9)) / .28)); r.finish();
  }
  // Standing or shuffling, a foot stays where it is until the body has moved off it, then steps, one at a time.
  stance(x, z, yaw, low, dt) {
    const r = this.rig, fx = Math.sin(yaw), fz = Math.cos(yaw), w = this.was ??= {x, z}, k = dt > 1e-4 ? .1 / dt : 0; let gx = (x - w.x) * k, gz = (z - w.z) * k; if (!this.standing || Math.hypot(gx, gz) > .6) gx = gz = 0; w.x = x; w.z = z;
    for (const [side, s] of SIDES) {
      const o = this.feet[side], ahead = s * (.18 * low + .04), hx = x + fz * s * .26 + fx * ahead, hz = z - fx * s * .26 + fz * ahead, turn = yaw + s * .38, gap = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
      if (!this.standing) { const p = r.at(side + 'Foot'); o.k = 1; o.x = p[0]; o.z = p[2]; o.yaw = yaw + s * .2; }
      const off = Math.hypot(hx - o.x, hz - o.z); if (off > .9) { o.k = 1; o.x = hx; o.z = hz; o.yaw = turn; continue; }
      if (o.k >= 1 && (off > .45 || (off > .1 || Math.abs(gap(turn, o.yaw)) > .45) && this.feet[s > 0 ? 'Right' : 'Left'].k >= 1)) { o.k = 0; o.fx = o.x; o.fz = o.z; o.from = o.yaw; }
      if (o.k < 1) { o.k = Math.min(1, o.k + dt / .2); const e = ease(o.k); o.x = lerp(o.fx, hx + gx, e); o.z = lerp(o.fz, hz + gz, e); o.yaw = o.from + gap(turn, o.from) * e; }
    }
    this.standing = true;
  }
  hurl(u, x, z, yaw, watch) {
    const r = this.rig, fx = Math.sin(yaw), fz = Math.cos(yaw), at = (p, [l, h, a]) => V(p[0] + fz * l + fx * a, p[1] + h, p[2] - fx * l + fz * a), h = track(THROW.hips, u), L = at([x, 0, z], track(THROW.footL, u)), R = at([x, 0, z], track(THROW.footR, u));
    r.reset(); r.bent = null; r.settle(); r.torso(at([x, 0, z], [h[0], h[1] * r.hip, h[2]]), yaw + track(THROW.low, u), track(THROW.pitch, u) * .35, track(THROW.roll, u) * .3, yaw + track(THROW.chest, u), track(THROW.pitch, u), track(THROW.roll, u), watch);
    for (const [side, s] of SIDES) { r.turn(side + 'Shoulder', r.top); r.carry(r.id[side + 'Arm']); r.hand(side, at(r.at(side + 'Arm'), track(s > 0 ? THROW.left : THROW.right, u)), s > 0 ? V(.7, -.6, -.3) : V(-.8, -.1, -.5), s > 0 ? .3 : u < 0 ? .55 : .2); }
    r.foot('Left', L[0], Math.max(0, L[1]), L[2], yaw + .1); r.foot('Right', R[0], Math.max(0, R[1]), R[2], yaw - 1.1 * (1 - ease((u - .03) / .2)), .9 * ease((u + .08) / .12) * (1 - ease((u - .18) / .12)));
  }
}

// Umpire. Stands behind the far stumps and signals the result.
export class Umpire {
  constructor(info, buffer, maps, quality) { this.rig = new Rig(info, buffer, maps, {quality}); this.k = 0; this.sign = null; this.skip = 0; }
  update(now, dt, sign) {
    const r = this.rig; if (sign) this.sign = sign; const was = this.k; this.k = clamp(this.k + (sign ? dt : -dt) / .35, 0, 1);
    if (!this.k && !was && this.skip++ % 3) return;       // he only breathes, so a third of the frames is plenty
    r.reset(); r.clip('idle', now + 1.3, 1, -.45, -22, 0); r.curl('Left', .32); r.curl('Right', .32); r.forward(); r.top = [0, 0, 0, 1]; r.bent = null;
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
