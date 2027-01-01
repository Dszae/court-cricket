// Ball, bat and ground. The batter's stumps stand at the origin, the bowler is at -z, +x is the off side of a right-hander.
// Everything runs in fixed steps, so it plays the same at any frame rate. No screen code here, so Node can test it.
import {COURT, PADS, BLOCKS, BALL, STUMPS, BLADE, AIR, SURFACES, STRENGTH, SWING, DELIVERIES, LEVELS} from './config.js';

export const STEP = 1 / 240, FINE = 10;       // the bat moves 6 cm in a step, so near it each step is cut in ten
export const RELEASE = [.38, 2.06, -(COURT.pitch - COURT.crease - .35)];
const area = Math.PI * BALL.radius ** 2;

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const size = a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
export const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const unit = a => scale(a, 1 / (size(a) || 1));
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

export const newBall = (p, v, spin = [0, 0, 0], swing = 0) => ({p: [...p], v: [...v], spin: [...spin], swing, bounces: 0, rolling: false});
export const copyBall = b => ({...b, p: [...b.p], v: [...b.v], spin: [...b.spin]});

// Gravity, drag, the sideways force of a tilted seam (until it bounces), and the Magnus force of spin.
function fly(b, dt) {
  const speed = size(b.v) || 1e-6, k = .5 * AIR.density * area / BALL.mass;
  let a = scale(b.v, -k * BALL.drag * speed);
  a[1] -= AIR.gravity;
  const turning = size(b.spin), lift = clamp(BALL.radius * turning / speed, 0, .35);
  if (lift > .002) a = add(a, cross(b.spin, b.v), k * lift * speed / turning);
  if (b.swing && !b.bounces) a[0] += b.swing * k * .3 * speed * speed;
  b.v = add(b.v, a, dt); b.p = add(b.p, b.v, dt);
}

// An impact with something much heavier. e is how much speed comes back. Friction works on the slip where they touch,
// so it slows the ball and changes its spin together. For a solid ball the pull needed to stop the slip is slip / (3.5 / m).
function impact(b, n, e, grip, moving = [0, 0, 0], other = Infinity) {
  const arm = scale(n, -BALL.radius), rel = add(add(b.v, moving, -1), cross(b.spin, arm)), into = dot(rel, n);
  if (into >= 0) return 0;
  const inverse = 1 / BALL.mass + 1 / other, push = -(1 + e) * into / inverse;
  const slip = add(rel, n, -into), fast = size(slip);
  b.v = add(b.v, n, push / BALL.mass);
  if (fast > 1e-6) {
    const pull = Math.min(grip * push, fast / (inverse + 2.5 / BALL.mass)), dir = scale(slip, -1 / fast);
    b.v = add(b.v, dir, pull / BALL.mass);
    b.spin = add(b.spin, cross(arm, dir), pull / (.4 * BALL.mass * BALL.radius ** 2));
  }
  return -into;
}

const onMat = p => Math.abs(p[0]) < 1.36 && p[2] < 1.25 && p[2] > -COURT.pitch - 1.25;
const RIM = .012;       // half the thickness of the hoop's iron
// Off the front of the tall building the ball always clears the campus wall and comes down on the court, which a true bounce would only manage half the time.
function rebound(b) {
  const up = Math.max(b.v[1] * .5, 2), t = (up + Math.sqrt(up * up + 2 * AIR.gravity * b.p[1])) / AIR.gravity; b.v = [clamp(b.v[0], (-5 - b.p[0]) / t, (5 - b.p[0]) / t), up, Math.max(b.v[2], 13 / t)]; b.spin = [0, 0, 0];
}
const FOAM = [[-COURT.net, PADS.gate[0]], [PADS.gate[1], COURT.net]].map(([x0, x1]) => ({a: [x0, -PADS.z], b: [x1, -PADS.z], top: PADS.high, bounce: .2, kind: 'pad'}));
export function makeWorld({walls = [], steps = [], rims = [], roofs = [], people = []} = {}) {       // people: whoever stands still on the court, as upright cylinders
  const solid = [...walls, ...FOAM].map(w => { const d = [w.b[0] - w.a[0], w.b[1] - w.a[1]], l = Math.hypot(...d); return {...w, l, u: [d[0] / l, d[1] / l]}; });
  // Ball against the hoop's ring. It is thin, so the way since the last step is checked in small pieces.
  function hoop(b, from) {
    for (const {at, r} of rims) {
      if (Math.abs(b.p[1] - at[1]) > .4 || Math.hypot(b.p[0] - at[0], b.p[2] - at[2]) > r + .4) continue;
      const pieces = Math.ceil(size(add(b.p, from, -1)) / .02) || 1;
      for (let i = 1; i <= pieces; i++) {
        const q = mix(from, b.p, i / pieces), x = q[0] - at[0] || 1e-9, z = q[2] - at[2], out = Math.hypot(x, z), gap = [x - x / out * r, q[1] - at[1], z - z / out * r], far = size(gap);
        if (far > BALL.radius + RIM || dot(gap, b.v) >= 0) continue;
        const n = scale(gap, 1 / (far || 1)); b.p = add(q, n, BALL.radius + RIM - far); return {kind: 'wall', what: 'rim', force: impact(b, n, .55, .3)};
      }
    }
    return null;
  }
  const over = (q, x, z) => { let side = 0; for (let i = 0; i < 4; i++) { const [ax, az] = q[i], [bx, bz] = q[(i + 1) % 4], s = Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax)); if (s && side && s !== side) return false; side ||= s; } return true; };
  // What lies under a point: a roof if it is above one, else the ground.
  const floor = ([x, y, z]) => { let low = 0; for (const s of steps) if (z < s.z) low = s.y; for (const r of roofs) if (r.y > low && y > r.y - .25 && over(r.at, x, z)) low = r.y; return low; };
  // One fixed step. Returns what the ball touched.
  function advance(b, dt = STEP) {
    const from = b.p; let event = null;
    if (b.rolling) {
      const speed = Math.hypot(b.v[0], b.v[2]), slow = Math.max(0, speed - SURFACES.rolling * dt), k = speed ? slow / speed : 0;
      b.v = [b.v[0] * k, 0, b.v[2] * k]; b.p = add(b.p, b.v, dt); const ground = floor(b.p) + BALL.radius; if (b.p[1] - ground > .05) b.rolling = false; else b.p[1] = ground;       // off an edge it falls
      b.spin = [b.v[2] / BALL.radius, 0, -b.v[0] / BALL.radius];       // it turns exactly as fast as it travels
    } else {
      fly(b, dt);
      const ground = floor(b.p) + BALL.radius;
      if (b.p[1] < ground && b.v[1] < 0) {
        const down = -b.v[1], s = onMat(b.p) ? SURFACES.mat : SURFACES.concrete;
        b.p[1] = ground; b.bounces++; if (b.seam && b.bounces === 1) b.v[0] += b.seam;       // the raised seam grips and kicks it sideways, once
        impact(b, [0, 1, 0], clamp(s.bounce - s.fade * down, .38, .72), s.grip);
        event = {kind: 'ground', force: down};
        if (b.v[1] < .35) { b.rolling = true; b.v[1] = 0; }
      }
    }
    if (Math.abs(b.p[0]) < 3.5 && b.p[2] < 1 && b.p[2] > -20.8) return event;       // nothing solid stands on the pitch
    event = hoop(b, from) || event;
    for (const o of people) {
      const x = b.p[0] - o.x, z = b.p[2] - o.z, away = Math.hypot(x, z), deep = o.r + BALL.radius - away; if (b.p[1] > o.top || deep <= 0 || away < 1e-6) continue;
      const n = [x / away, 0, z / away]; b.p = add(b.p, n, deep); const force = impact(b, n, .12, .4); if (force > .5) event = {kind: 'wall', what: 'person', force};
    }
    for (const w of solid) {
      if (b.p[1] > w.top || b.p[1] < (w.bottom ?? -1)) continue;
      const s0 = (from[0] - w.a[0]) * -w.u[1] + (from[2] - w.a[1]) * w.u[0], s1 = (b.p[0] - w.a[0]) * -w.u[1] + (b.p[2] - w.a[1]) * w.u[0];
      const s = Math.sign(s0) || 1; if (s1 * s > BALL.radius || s0 * s < 0) continue;
      const along = (b.p[0] - w.a[0]) * w.u[0] + (b.p[2] - w.a[1]) * w.u[1]; if (along < 0 || along > w.l) continue;
      if (s0 * s > BALL.radius + .5) continue;       // it was never beside this wall
      const n = [-w.u[1] * s, 0, w.u[0] * s]; b.p = add(b.p, n, BALL.radius - s1 * s);
      const force = impact(b, n, w.bounce, .3); if (w.kind === 'tower' && n[2] > .9 && b.p[1] > 2) rebound(b); if (force > .5) event = {kind: 'wall', what: w.kind, force};
    }
    return event;
  }
  return {advance, floor};
}
const open = makeWorld();       // the pitch alone, for working things out quickly

// ---- Bowling ----
const between = ([a, b], random) => a + (b - a) * random();
function choose(weights, random) { const all = Object.entries(weights); let r = random() * all.reduce((s, [, w]) => s + w, 0); for (const [k, w] of all) if ((r -= w) <= 0) return k; return all[0][0]; }

// Works out the release that really pitches on the chosen spot and ends on the chosen line.
// mix: a bowler's own deliveries. spot: {x, length} aims at a point on the pitch, and wild (1 is normal) says how far he misses it.
export function bowl(random = Math.random, {level = LEVELS.intermediate, quick = 0, type, mix: own, spot, wild = 1} = {}) {
  const key = type || choose(own || level.mix, random), d = DELIVERIES[key], scatter = level.scatter * wild, miss = (random() + random() - 1) * scatter;
  const pace = between(d.pace, random) * level.pace * (1 + quick), swing = d.swing || 0, line = between(d.line, random) + miss * .16, seam = d.seam ? (random() * 2 - 1) * d.seam : 0, wide = spot && spot.x + miss * .3;
  const length = d.length ? Math.max(.5, (spot ? spot.length : between(d.length, random)) + (random() + random() - 1) * scatter * (spot ? 1 : .5)) : 0, height = d.height ? between(d.height, random) : 0;
  const spin = [d.top ?? -pace / BALL.radius * .12, 0, d.spin || 0]; let up = d.length ? -.05 : .07, turn = -.01, start, b;
  for (let i = 0; i < 16; i++) {
    b = newBall(RELEASE, [pace * Math.sin(turn) * Math.cos(up), pace * Math.sin(up), pace * Math.cos(turn) * Math.cos(up)], spin, swing); b.seam = seam; start = copyBall(b);
    if (d.length) { while (!b.bounces && b.p[2] < 3) open.advance(b); up += (-length - b.p[2]) * .011; if (spot) turn += (wide - b.p[0]) / (COURT.pitch - length) * .8; }
    else { while (b.p[2] < -1.4) open.advance(b); up += (height - b.p[1]) * .045; }
    while (b.p[2] < 0 && !b.rolling) open.advance(b);
    if (!spot || !d.length) turn += ((spot ? wide : line) - b.p[0]) / COURT.pitch * .8;
  }
  return {key, name: d.name, pace, ball: start, spin: d.spin || 0, swing};
}

// Where and when an untouched ball reaches a line in front of the stumps.
export function forecast(ball, z) {
  const b = copyBall(ball); let t = 0;
  while (b.p[2] < z && t < 4) { open.advance(b); t += STEP; }
  const back = b.v[2] > 0 ? (b.p[2] - z) / b.v[2] : 0;
  return {t: t - back, at: add(b.p, b.v, -back)};
}

// How far a hit would travel before it lands, with nothing in the way.
export function carry(ball) { const b = copyBall(ball); for (let i = 0; i < 480 && (b.p[1] > BALL.radius || b.v[1] > 0); i++) fly(b, 1 / 80); return Math.hypot(b.p[0] - ball.p[0], b.p[2] - ball.p[2]); }

// ---- Batting ----
const deg = Math.PI / 180;
export const STRIDE_OUT = 1.2;       // how far he comes down the pitch when he steps out
// off: how far a batter misjudges the ball, sideways and up. Only the computer's batters do.
// A swipe gives a direction (0 straight, + off side), in the air or along the ground, and how hard. The ball decides the rest.
export function planShot(ball, {aim = 0, loft = true, power = 1, defend = false, charge = false, off}, level = LEVELS.intermediate) {
  let turn = clamp(aim, -85 * deg, 85 * deg); const a = Math.abs(turn), height = forecast(ball, -1.4).at[1];
  const flat = !defend && a > 48 * deg;       // a bat swung across the line, for square shots
  let z = -1.5, name, pose = defend ? 'block' : 'drive';
  if (defend) { name = 'Defensive shot'; turn = 0; z = -1.25; }
  else if (flat && turn > 0 && a > 66 * deg && height < .5 && size(ball.v) < 19) { z = -1.62; name = 'Reverse sweep'; pose = 'off'; }       // only against a slow, low ball
  else if (flat && turn > 0) { z = -1.05; pose = 'off'; name = a > 72 * deg ? 'Late cut' : height > .55 ? 'Cut shot' : 'Square drive'; }
  else if (flat) { z = -1.6; pose = 'leg'; name = height > .98 ? 'Hook shot' : height > .5 ? 'Pull shot' : 'Sweep'; }
  else if (turn > 26 * deg) name = 'Cover drive'; else if (turn > 11 * deg) name = 'Off drive'; else if (turn < -26 * deg) name = 'Flick'; else if (turn < -14 * deg) name = 'On drive'; else name = 'Straight drive';
  if (charge) z -= STRIDE_OUT;
  if (loft && !defend) name = `Lofted ${name.toLowerCase()}`;
  const cast = forecast(ball, z), at = [cast.at[0] + (off?.[0] || 0), clamp(cast.at[1] + (off?.[1] || 0), .14, flat ? 1.55 : 1.05), z], rising = Math.max(0, (cast.at[1] - forecast(ball, z - .25).at[1]) / .25);
  const lift = defend ? -.22 - rising * .4 : loft ? .33 : -.07 - rising * .55;       // he rolls his wrists over a ball that is still climbing
  // The ball leaves wider than the face points, because it also bounces off it. So the face turns less than the shot does.
  const face = turn * .62, f = [Math.sin(face), 0, -Math.cos(face)];
  // The bat turns in the plane of two directions: where it hangs at contact, and where its face pushes.
  const drop = flat ? .16 : 0, hang = flat ? unit([Math.cos(face), -drop, Math.sin(face)]) : unit([.09, -1, 0]);
  const push = flat ? unit(add([f[0] * Math.cos(lift), Math.sin(lift) + .001, f[2] * Math.cos(lift)], hang, -dot([f[0] * Math.cos(lift), Math.sin(lift), f[2] * Math.cos(lift)], hang))) : unit(add(f, hang, -dot(f, hang)));
  const strength = defend ? 0 : clamp(power, .72, 1) * (loft ? STRENGTH.loft : STRENGTH.ground);
  return {name, pose, shift: charge ? STRIDE_OUT : 0, defend, flat, loft: loft && !defend, aim: turn, at, t: cast.t, hang, push, tilt: flat ? 0 : lift, power: strength, spin: defend ? 1.2 : 11.5 * strength, drive: defend ? .5 : (flat ? 5.6 : 7.2) * strength, level};
}

const hermite = (t, a, b, va, vb, T) => { const u = clamp(t / T, 0, 1), u2 = u * u, u3 = u2 * u; return a * (2 * u3 - 3 * u2 + 1) + va * T * (u3 - 2 * u2 + u) + b * (3 * u2 - 2 * u3) + vb * T * (u3 - u2); };
const hermites = (t, a, b, va, vb, T) => [0, 1, 2].map(i => hermite(t, a[i], b[i], va[i], vb[i], T));
// Backlift: hands by the back hip, bat up behind with its face half open.
export const LIFT = {hands: [-.2, 1.08, -.72], down: unit([.16, .86, .5]), face: unit([.35, .42, -.82])};
const FINISH = {straight: {hands: [-.30, 1.52, -1.28], tilt: 2.75}, flat: {hands: [-.62, 1.36, -1.2], tilt: 2.1}};

// The bat through one shot. s is time from the planned contact. The same pose is drawn and used to hit the ball.
export function batAt(plan, s) {
  const out = [0, 0, -plan.shift], lead = plan.lead ?? SWING.lead, follow = SWING.follow, turn = plan.spin, contact = add(plan.at, add(scale(plan.hang, Math.cos(plan.tilt)), plan.push, Math.sin(plan.tilt)), -BLADE.sweet);
  const end = plan.defend ? {hands: add(contact, [0, .02, -.05]), tilt: plan.tilt + .05} : plan.flat ? {...FINISH.flat, hands: add(plan.aim > 0 ? [.1, 1.42, -1.5] : FINISH.flat.hands, out)} : {...FINISH.straight, hands: add(FINISH.straight.hands, out)};
  const tilt = s < 0 ? hermite(s + lead, plan.defend ? -1.2 : -1.9, plan.tilt, 0, turn, lead) : hermite(s, plan.tilt, end.tilt, turn, 0, follow);
  const pushing = scale(plan.push, plan.drive), hands = s < 0 ? hermites(s + lead, add(LIFT.hands, out), contact, [0, 0, 0], pushing, lead) : hermites(s, contact, end.hands, pushing, [0, 0, 0], follow);
  let down = add(scale(plan.hang, Math.cos(tilt)), plan.push, Math.sin(tilt)), face = add(scale(plan.push, Math.cos(tilt)), plan.hang, -Math.sin(tilt));
  const join = smooth((s + lead) / (lead * .55));       // out of the backlift
  if (join < 1) { down = unit(mix(LIFT.down, down, join)); face = mix(LIFT.face, face, join); face = unit(add(face, down, -dot(face, down))); }
  return {hands, down, face, side: cross(face, down)};
}

// ---- The batter's body ----
// Where the drawn batter's joints are: hips, neck, head, left knee and foot, right knee and foot. In a shot x and z count from the hands at contact.
// The poses come from people.js, and a test compares the two.
const POSE = {
  stand: [[-.54, .82, -.92], [-.38, 1.34, -.91], [-.33, 1.5, -.94], [-.35, .5, -1.21], [-.57, .05, -1.31], [-.31, .48, -.74], [-.56, .05, -.68]],
  drive: [[-0.21, 0.83, 0.19], [-0.15, 1.35, 0.06], [-0.12, 1.52, 0.01], [-0.14, 0.54, -0.18], [-0.28, 0.05, -0.21], [-0.27, 0.48, 0.48], [-0.49, 0.05, 0.66]],
  off: [[-.36, .82, .17], [-.2, 1.34, .13], [-.16, 1.48, .09], [-.1, .49, .05], [-.27, .05, .14], [-.11, .46, .34], [-.33, .05, .44]],
  leg: [[-.14, .78, .3], [-.04, 1.31, .21], [-.02, 1.45, .16], [-.25, .44, -.05], [-.38, .05, .18], [.18, .44, .47], [-.02, .05, .65]],
  block: [[-0.19, 0.83, 0.06], [-0.05, 1.34, -0.05], [-0.01, 1.5, -0.1], [-0.1, 0.54, -0.32], [-0.26, 0.05, -0.35], [-0.26, 0.49, 0.4], [-0.44, 0.05, 0.62]],
};
const LIMBS = [[0, 1, .15], [1, 2, .12], [0, 3, .085], [3, 4, .085], [0, 5, .085], [5, 6, .085]];       // from joint, to joint, thickness
// s as in batAt. He strides into the shot, holds it, and walks back to his stance. out: how far he has come down the pitch.
export function bodyAt(plan, s, out = 0) {
  const stand = out ? POSE.stand.map(j => [j[0], j[1], j[2] - out]) : POSE.stand; if (!plan) return stand;
  const pose = POSE[plan.pose], k = smooth((s + plan.lead) / (plan.lead * .92)) * (1 - smooth((s - SWING.follow - .7) / .75));
  const hands = batAt(plan, 0).hands; return pose.map((j, i) => mix(stand[i], [hands[0] + j[0], j[1], hands[2] + j[2]], k));
}
// Ball against the body: pads and clothes take most of the speed out of it.
function strike(b, plan, s, out) {
  if (b.p[1] > 1.8 || b.p[2] < -2.6 - out || b.p[2] > .3 || Math.abs(b.p[0] + .4) > 1.2) return null;
  const body = bodyAt(plan, s, out); let best = null, deep = 0;
  for (const [i, j, r] of LIMBS) {
    const a = body[i], along = add(body[j], a, -1), gap = add(b.p, add(a, along, clamp(dot(add(b.p, a, -1), along) / dot(along, along), 0, 1)), -1);
    if (b.rolling) gap[1] = 0;       // it stays on the ground
    const far = size(gap), into = r + BALL.radius - far; if (into > deep && far > 1e-6) { deep = into; best = scale(gap, 1 / far); }
  }
  if (!best) return null;
  const was = copyBall(b); b.p = add(b.p, best, deep); b.swing = 0;
  const force = impact(b, best, .15, .3); return force ? {kind: 'body', force, was} : null;
}

// Ball against the blade, treated as a thin box. The hit weakens away from the sweet spot, and edges deflect.
function meet(b, plan, s) {
  const bat = batAt(plan, s), rel = add(b.p, bat.hands, -1);
  if (dot(rel, rel) > .7) return null;
  const along = dot(rel, bat.down), across = dot(rel, bat.side), out = dot(rel, bat.face);
  const c = [clamp(along, BLADE.top, BLADE.top + BLADE.length), clamp(across, -BLADE.half, BLADE.half), clamp(out, -BLADE.thick, BLADE.thick)];
  const near = add(add(add(bat.hands, bat.down, c[0]), bat.side, c[1]), bat.face, c[2]), gap = add(b.p, near, -1), far = size(gap);
  if (far > BALL.radius) return null;
  const n = far > 1e-6 ? scale(gap, 1 / far) : bat.face, then = batAt(plan, s - 1e-4);
  const was = add(add(add(then.hands, then.down, c[0]), then.side, c[1]), then.face, c[2]), moving = scale(add(near, was, -1), 1e4);
  const off = Math.abs(c[0] - BLADE.sweet), edge = Math.abs(across) / BLADE.half, middle = clamp(1 - (off / .3) ** 2, 0, 1) * clamp(1.25 - .55 * edge * edge, .2, 1);
  // A mistimed swing has less of the body behind it.
  const weight = 1 - .72 * smooth((Math.abs(s) - .022) / .075);
  // Away from the middle the bat twists in the hands, so it acts lighter and gives less back.
  const force = impact(b, n, plan.defend ? .1 : (.12 + .42 * middle) * weight, .25, moving, (plan.defend ? .45 : 1.15) * weight / (1 + (off / .22) ** 2 + .5 * edge * edge));
  if (!force) return null;
  // The hands hold the bat up, so the ball never carries on through it.
  const leaving = dot(add(b.v, moving, -1), n); if (leaving < .4) b.v = add(b.v, n, .4 - leaving);
  b.p = add(near, n, BALL.radius + 1e-4); b.bounces = 0; b.rolling = false; b.swing = 0; b.seam = 0;
  const speed = size(b.v), edged = edge > .92 && dot(n, bat.face) < .92 || edge > 1.05;
  return {kind: 'bat', force, middle, edged, speed, angle: Math.atan2(b.v[0], -b.v[2]), rise: Math.asin(clamp(b.v[1] / (speed || 1), -1, 1)), at: near, along: c[0] - BLADE.sweet, side: across};
}

// ---- Wickets the ball decides ----
// The ball meets the stumps that stand at z = end. Each one it touches takes a push, and the ball loses as much. Returns those pushes, for wicket.js.
// A stump hit away from its middle turns as well as moves, so up there and down there it acts lighter.
export function knock(b, end) {
  const way = Math.sign(b.v[2]) || 1, reach = BALL.radius + STUMPS.radius, hits = [], from = [...b.p]; b.swing = 0; b.rolling = false;
  if (from[1] > STUMPS.height) { b.v = scale(b.v, .97); return hits; }       // over the top, through the bails
  for (const i of [0, 1, 2].sort((p, q) => Math.abs(from[0] - (p - 1) * STUMPS.gap) - Math.abs(from[0] - (q - 1) * STUMPS.gap))) {
    const x = (i - 1) * STUMPS.gap, side = (from[0] - x) / reach; if (Math.abs(side) >= 1) continue;
    const n = [side, 0, -way * Math.sqrt(1 - side * side)], arm = from[1] - STUMPS.height / 2, was = b.v, m = STUMPS.mass;
    if (!impact(b, n, .35, .25, [0, 0, 0], 1 / (1 / m + 12 * arm * arm / (m * STUMPS.height ** 2)))) continue;
    if (!hits.length) b.p = [x + n[0] * reach, from[1], end + n[2] * reach]; hits.push({i, y: from[1], push: scale(add(was, b.v, -1), BALL.mass)});
  }
  return hits;
}
// Leg before, Law 36. was: the ball as it met the body. pitched: where it bounced across the pitch, or null.
export function legBefore(was, pitched, offered) {
  const line = STUMPS.half + BALL.radius, x = was.p[0];
  if (pitched !== null && pitched < -line || x < -line || x > line && offered) return false;       // pitched outside leg, or hit outside the line
  const end = forecast(was, 0); return end.t < 1 && Math.abs(end.at[0]) < STUMPS.half + BALL.radius * .5 && end.at[1] < STUMPS.height;
}
// Hit wicket, Law 35: any part of the blade in the batter's own stumps.
const clips = (plan, s) => { const b = batAt(plan, s); for (let k = BLADE.top; k <= BLADE.top + BLADE.length; k += .08) { const q = add(b.hands, b.down, k); if (Math.abs(q[2]) < .035 && Math.abs(q[0]) < STUMPS.half + .02 && q[1] < STUMPS.height) return true; } return false; };

// ---- One ball, from the bowler's hand until it is dead ----
// field is asked what happens about a hit. The bowler alone (fielder.js) also decides the runs. A whole side (team.js) has field.team set:
// then the batters really run, byes and overthrows count, and the result carries what the rules engine needs.
// rules: see rules.js. noball and free (a free hit) protect the batter. charge: he steps out to this ball.
export function makeDelivery(world, thrown, {rules = {wides: false}, level = LEVELS.intermediate, field = null, noball = false, free = false} = {}) {
  const ball = copyBall(thrown.ball), ideal = forecast(thrown.ball, -1.5), team = !!field?.team, board = rules.board !== false, roof = rules.roof || 'out';
  const d = {ball, thrown, ideal, noball, free, safe: noball || free, charge: false, time: 0, plan: null, swungAt: null, early: null, hit: null, hitAt: null, result: null, far: 0, carry: 0, landed: false, touched: false, glass: false, bowled: false, caught: false, held: false, padded: null, pitched: null, live: null, from: 'bat', wide: false, step, swing, stepOut, out};
  let spare = 0, lastZ = 0;
  // at is only given by replays and by the computer's batters, who know when they will swing.
  function swing(shot, at) {
    if (d.swungAt !== null || d.result || d.time > ideal.t + .12) return false;
    d.shot = shot; d.swungAt = at ?? d.time + spare; d.plan = planShot(thrown.ball, {...shot, charge: d.charge}, level);
    const late = d.swungAt + SWING.lead - d.plan.t; d.early = -late;       // positive: swung too soon
    d.plan.lead = clamp(SWING.lead - late * (1 - level.assist), .1, .24);
    return true;
  }
  function stepOut() { if (d.swungAt === null && d.time < .2) d.charge = true; return d.charge; }
  function out() { if (!d.charge) return 0; const s = d.moment(); return STRIDE_OUT * smooth((d.time - .1) / .5) * (1 - smooth(((s ?? d.time - ideal.t) - .5) / .8)); }
  d.ahead = () => spare;       // time already asked for that doesn't fill a step yet
  d.moment = () => d.plan ? d.time - d.swungAt - d.plan.lead : null;       // the s of batAt
  const finish = (kind, runs = 0, why = '', how = '', more) => { d.result = {kind, runs, why, how, ...more}; };
  const wicket = (how, why, more) => finish('out', 0, why, how, {out: {how, who: 'striker', end: 'near', ...more}});
  const open_ = from => { d.live = d.time; d.from = from; field.start(d); };
  // Did the ball go through the batter's stumps in this step?
  function crossing() { const [x, y, z] = ball.p; return z > -.02 && z - ball.v[2] * STEP <= -.02 && Math.abs(x) < STUMPS.half + BALL.radius && y < STUMPS.height + BALL.radius; }
  // A hit on its way past the bowler's stumps doesn't go through them.
  function stray(z0, events) {
    const [x, y, z] = ball.p, end = -COURT.pitch; if (d.strayed || d.handled || d.held || d.live === null || (z0 - end) * (z - end) > 0 || z0 === z || Math.abs(x) >= STUMPS.half + BALL.radius || y >= STUMPS.height + BALL.radius) return;
    d.strayed = true; events.push({kind: 'stumps', end: 'far', hits: knock(ball, end), stray: true}); field?.rethink(d);
  }
  function judge() {
    const [x, y, z] = ball.p;
    if (team ? !d.handled && crossing() : !d.hit && crossing()) {
      if (!d.broken) { d.broken = true; d.smash = knock(ball, 0); if (!d.safe) { d.bowled = true; return wicket('bowled', d.hit ? 'Played on' : 'Bowled'); } }
    }
    if (!d.hit && d.live === null) {
      if (z > -.02 && z - ball.v[2] * STEP <= -.02) d.wide = d.padded === null && (team || d.swungAt === null) && (Math.abs(x) > .89 || y > 1.9);
      if (team) { if (d.padded !== null || z > .2 || d.broken) open_(d.padded !== null ? 'legBye' : 'bye'); else return; }
      else {
        if (d.padded !== null && (z > 1.2 || d.time - d.padded > .5)) return finish('dot', 0, 'Hit the body');       // it may still roll on to the stumps
        if (z > 1.2) { if (d.wide) finish('wide', rules.wides ? 1 : 0, 'Wide ball'); else finish('dot', 0, d.swungAt === null ? 'Left alone' : 'Missed'); }
        return;
      }
    }
    const bat = d.from === 'bat', ran = field?.ran || 0;
    if (d.glass && board && bat) return finish('runs', 6, 'Off the backboard', '', {boundary: true});
    const gone = Math.hypot(x, z + 1.4); if (!d.landed) d.carry = gone; d.far = Math.max(d.far, gone);
    const crossed = z < -COURT.front && lastZ >= -COURT.front; lastZ = z;       // coming in from the side, off a building, doesn't count
    if (crossed && Math.abs(x) <= COURT.rope) return d.thrownIn ? finish('runs', 4 + ran, 'Overthrows', '', {boundary: true, ran}) : finish('runs', d.landed || d.touched || !bat ? 4 : 6, '', '', {boundary: true});
    // Their walls stop anything lower, so a ball above the footprint that has touched nothing went over the roof.
    const over = bat && !d.landed && !d.touched && BLOCKS.find(b => x > b.x[0] && x < b.x[1] && z > b.z[0] && z < b.z[1]);
    if (over) { const why = `Over ${over.name}`; return roof === 'six' ? finish('runs', 6, why, '', {boundary: true}) : d.hit.edged || d.safe ? finish('dot', 0, why, 'edged') : finish('out', 0, why, 'side', {out: {how: 'side', who: 'striker', end: 'near'}}); }
    const say = field?.judge(d); if (say) return finish(say.kind, say.runs, say.why, say.how, say.more);
    if (!field && (ball.rolling && Math.hypot(ball.v[0], ball.v[2]) < .3)) { const runs = clamp(Math.floor(d.far / 8), 0, 3); finish(runs ? 'runs' : 'dot', runs, runs ? '' : 'No run'); }
  }
  function conclude(events) {
    if (d.result) return; judge(); if (!d.result) return;
    if (team) Object.assign(d.result, {wide: d.wide && !d.hit, noball, from: d.wide && !d.hit ? 'wide' : d.from});
    events.push({...d.result, kind: 'result', outcome: d.result.kind});
  }
  function step(dt) {
    const events = []; spare += dt;
    while (spare >= STEP) {
      spare -= STEP; let event = null; const s = d.moment(), way = d.charge ? out() : 0;
      if (d.held) { d.time += STEP; field?.step?.(d, STEP, events); if (team) conclude(events); continue; }       // somebody has it
      if (d.plan && !d.hit && !d.result && s > -d.plan.lead - STEP && s < SWING.follow && ball.p[2] > -2.9 - d.plan.shift && ball.p[2] < .4) {
        for (let i = 0; i < FINE && !event; i++) { const e = world.advance(ball, STEP / FINE); if (e) { events.push(e); if (e.kind === 'ground') d.pitched ??= ball.p[0]; } event = meet(ball, d.plan, s + (i + 1) * STEP / FINE); }
        if (event) { d.hit = event; d.hitAt = d.time; d.live = d.time; d.from = 'bat'; event.carry = carry(ball); events.push(event); field?.start(d); }
      } else {
        const z0 = ball.p[2]; event = world.advance(ball); stray(z0, events);
        if (event) { events.push({...event, at: [...ball.p]}); if (d.hit || d.live !== null) { if (event.kind === 'ground') d.landed = true; else { d.touched = true; d.glass ||= event.what === 'board'; field?.rethink(d); } } else if (event.kind === 'ground') d.pitched ??= ball.p[0]; }
      }
      const struck = event?.kind === 'bat' || d.handled ? null : strike(ball, d.plan, s, way);
      if (struck) {
        events.push({...struck, at: [...ball.p]});
        if (d.hit || d.live !== null) field?.rethink(d);
        else if (d.padded === null) { d.padded = d.time; if (team && rules.lbw && !d.safe && !d.result && legBefore(struck.was, d.pitched, !!d.plan)) { wicket('lbw', 'Leg before wicket'); Object.assign(d.result, {noball, from: 'bat'}); events.push({...d.result, kind: 'result', outcome: 'out'}); } }
      }
      if (team && d.plan && !d.safe && !d.result && s > -d.plan.lead && s < SWING.follow && clips(d.plan, s)) { d.broken = true; d.smash = null; wicket('hitwicket', 'Hit wicket'); Object.assign(d.result, {noball, wide: false, from: 'bat'}); events.push({...d.result, kind: 'result', outcome: 'out'}); }
      d.time += STEP;
      if (d.live !== null || team) field?.step?.(d, STEP, events);
      conclude(events);
    }
    return events;
  }
  return d;
}
