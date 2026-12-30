// Ball, bat and ground. Metres, seconds, kilograms. The batter's stumps stand at the origin, the bowler is at -z,
// +x is the off side of a right-handed batter. No screen code here, so Node can test it.

export const PITCH = 20.12, CREASE = 1.22, ROPE = 22.56, SIDE = 6.4;      // ROPE and SIDE are the painted lines of the basketball court
export const BALL = {mass: .16, radius: .036};
export const STUMPS = {height: .711, half: .114};
export const BLADE = {top: .16, length: .56, half: .054, thick: .024, sweet: .53};       // measured from the hands along the bat
const GRAVITY = 9.81, AIR = 1.2, DRAG = .42, STEP = 1 / 240, FINE = 10;
const area = Math.PI * BALL.radius ** 2;

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const size = a => Math.hypot(...a);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

export const newBall = (p, v, spin = [0, 0, 0], swing = 0) => ({p: [...p], v: [...v], spin: [...spin], swing, bounces: 0, rolling: false});

// Gravity, drag, the sideways force of a tilted seam, and the Magnus force of spin.
function fly(b, dt) {
  const speed = size(b.v) || 1e-6, k = .5 * AIR * area / BALL.mass;
  let a = scale(b.v, -k * DRAG * speed);
  a[1] -= GRAVITY;
  const lift = clamp(BALL.radius * size(b.spin) / speed, 0, .35);
  if (lift > 0) a = add(a, cross(b.spin, b.v), k * lift * speed / (size(b.spin) || 1));
  if (b.swing && !b.bounces) a[0] += b.swing * k * .3 * speed * speed;
  b.v = add(b.v, a, dt); b.p = add(b.p, b.v, dt);
}

// An impact with something much heavier. Friction works on the slip at the surface, so it also changes the spin.
function impact(b, n, e, grip, moving = [0, 0, 0], other = Infinity) {
  const arm = scale(n, -BALL.radius), rel = add(add(b.v, moving, -1), cross(b.spin, arm)), into = dot(rel, n);
  if (into >= 0) return 0;
  const inverse = 1 / BALL.mass + 1 / other, push = -(1 + e) * into / inverse;
  const slip = add(rel, n, -into), fast = size(slip);
  b.v = add(b.v, n, push / BALL.mass);
  if (fast > 1e-6) {
    const pull = Math.min(grip * push, fast / (inverse + 2.5 / BALL.mass)), dir = scale(slip, -1 / fast);      // a solid ball: 1/m + r²/I = 3.5/m
    b.v = add(b.v, dir, pull / BALL.mass);
    b.spin = add(b.spin, cross(arm, dir), pull / (.4 * BALL.mass * BALL.radius ** 2));
  }
  return -into;
}

export function makeWorld({walls = [], steps = []} = {}) {
  const solid = walls.map(w => { const d = [w.b[0] - w.a[0], w.b[1] - w.a[1]], l = Math.hypot(...d); return {...w, l, u: [d[0] / l, d[1] / l]}; });
  const floor = z => steps.reduce((y, s) => z < s.z ? s.y : y, 0);
  // One fixed step. Returns what the ball touched.
  function advance(b, dt = STEP) {
    const from = b.p; let event = null;
    if (b.rolling) {
      const speed = Math.hypot(b.v[0], b.v[2]), slow = Math.max(0, speed - 2 * dt);          // rough concrete
      b.v = speed ? [b.v[0] * slow / speed, 0, b.v[2] * slow / speed] : [0, 0, 0];
      b.p = add(b.p, b.v, dt); b.p[1] = floor(b.p[2]) + BALL.radius;
    } else {
      fly(b, dt);
      const ground = floor(b.p[2]) + BALL.radius;
      if (b.p[1] < ground && b.v[1] < 0) {
        const down = -b.v[1];
        b.p[1] = ground; b.bounces++;
        impact(b, [0, 1, 0], clamp(.68 - .012 * down, .4, .68), .28);
        event = {kind: 'ground', force: down};
        if (b.v[1] < .35) { b.rolling = true; b.v[1] = 0; }
      }
    }
    for (const w of solid) {
      if (b.p[1] > w.top || b.p[1] < (w.bottom ?? -1)) continue;
      const side = p => (p[0] - w.a[0]) * -w.u[1] + (p[2] - w.a[1]) * w.u[0], s0 = side(from), s1 = side(b.p);
      const along = (b.p[0] - w.a[0]) * w.u[0] + (b.p[2] - w.a[1]) * w.u[1], s = Math.sign(s0) || 1;
      if (along < 0 || along > w.l || s1 * s > BALL.radius || s0 * s < 0) continue;
      const n = [-w.u[1] * s, 0, w.u[0] * s]; b.p = add(b.p, n, BALL.radius - s1 * s);
      const force = impact(b, n, w.bounce, .3); if (force > .5) event = {kind: 'wall', force};
    }
    return event;
  }
  return {advance, floor};
}

const hermite = (t, a, b, va, vb, T) => { const u = clamp(t / T, 0, 1), u2 = u * u, u3 = u2 * u; return a * (2 * u3 - 3 * u2 + 1) + va * T * (u3 - 2 * u2 + u) + b * (3 * u2 - 2 * u3) + vb * T * (u3 - u2); };
export const LEAD = .16, FOLLOW = .32;

// The bat through one shot. `plan` is where the batter means to meet the ball. s is time from that moment.
export function batAt(plan, s) {
  const loft = plan.loft, turn = 11.5 * plan.power, drive = 7.2 * plan.power;
  const tilt = s < 0 ? hermite(s + LEAD, -1.75, loft, 0, turn, LEAD) : hermite(s, loft, 2.7, turn, 0, FOLLOW);       // toe ahead of the hands is positive
  const yaw = plan.aim - 2.6 * clamp(s, -.12, .12);                                                      // the wrists roll over, so early contact pulls to leg
  const y = plan.at[1] + Math.cos(loft) * BLADE.sweet, ahead = -plan.at[2] - Math.sin(loft) * BLADE.sweet;
  const fwd = s < 0 ? hermite(s + LEAD, .55, ahead, 0, drive, LEAD) : hermite(s, ahead, ahead + .25, drive, 0, FOLLOW);
  const up = s < 0 ? hermite(s + LEAD, 1.12, y, 0, .6, LEAD) : hermite(s, y, 1.5, .6, 0, FOLLOW);
  const f = [Math.sin(yaw), 0, -Math.cos(yaw)], side = [Math.cos(yaw), 0, Math.sin(yaw)];
  const down = [f[0] * Math.sin(tilt), -Math.cos(tilt), f[2] * Math.sin(tilt)], face = [f[0] * Math.cos(tilt), Math.sin(tilt), f[2] * Math.cos(tilt)];
  // The hands travel along the aim line through the meeting point.
  const slide = fwd + plan.at[2], hands = [plan.at[0] + Math.sin(plan.aim) * slide, up, plan.at[2] - Math.cos(plan.aim) * slide];
  return {hands, down, face, side, tilt, yaw};
}

// Ball against the blade, treated as a thin box. The hit weakens away from the sweet spot, and edges deflect.
function meet(b, plan, s, dt) {
  const bat = batAt(plan, s), rel = add(b.p, bat.hands, -1);
  const along = dot(rel, bat.down), across = dot(rel, bat.side), out = dot(rel, bat.face);
  const c = [clamp(along, BLADE.top, BLADE.top + BLADE.length), clamp(across, -BLADE.half, BLADE.half), clamp(out, -BLADE.thick, BLADE.thick)];
  const near = add(add(add(bat.hands, bat.down, c[0]), bat.side, c[1]), bat.face, c[2]), gap = add(b.p, near, -1), far = size(gap);
  if (far > BALL.radius) return null;
  const n = far > 1e-6 ? scale(gap, 1 / far) : bat.face;
  const then = batAt(plan, s - 1e-4), was = add(add(add(then.hands, then.down, c[0]), then.side, c[1]), then.face, c[2]), moving = scale(add(near, was, -1), 1e4);
  const off = Math.abs(c[0] - BLADE.sweet), edge = Math.abs(across) / BLADE.half, middle = clamp(1 - (off / .3) ** 2, 0, 1) * clamp(1.25 - .55 * edge * edge, .2, 1);
  const force = impact(b, n, .12 + .42 * middle, .25, moving, 1.15 / (1 + (off / .22) ** 2 + .5 * edge * edge));
  if (!force) return null;
  b.p = add(near, n, BALL.radius + 1e-4); b.bounces = 0; b.rolling = false; b.swing = 0;
  return {kind: 'bat', force, middle, late: s, clean: Math.abs(across) < BLADE.half && Math.abs(out) >= BLADE.thick - 1e-6 || dot(n, bat.face) > .9};
}

const DELIVERIES = [
  {name: 'Good length', pace: [23, 26], length: [5.4, 7], line: [-.05, .22]},
  {name: 'Full', pace: [23, 26.5], length: [2.8, 4.2], line: [-.08, .2]},
  {name: 'Outswinger', pace: [22.5, 25], length: [4, 6], line: [.02, .22], swing: .55},
  {name: 'Inswinger', pace: [22.5, 25], length: [4, 6], line: [-.1, .14], swing: -.55},
  {name: 'Off cutter', pace: [19, 21.5], length: [5, 6.6], line: [.05, .3], spin: -70},
  {name: 'Slower ball', pace: [16.5, 18.5], length: [4.2, 6], line: [-.05, .2]},
  {name: 'Short of a length', pace: [23, 25.5], length: [7.4, 8.8], line: [-.02, .2]},
];
export const RELEASE = [.38, 2.12, -(PITCH - CREASE - .35)];

// Aim a delivery: solve the release direction so that the ball really pitches on the chosen spot.
export function bowl(world, random = Math.random, quick = 0) {
  const pick = ([a, b]) => a + (b - a) * random(), d = DELIVERIES[Math.floor(random() * DELIVERIES.length)];
  const pace = pick(d.pace) * (1 + quick), z = -pick(d.length), swing = d.swing || 0, spin = [-pace / BALL.radius * .12, 0, d.spin || 0], line = pick(d.line);
  let up = -.02, turn = 0, b;
  for (let i = 0; i < 14; i++) {
    b = newBall(RELEASE, [pace * Math.sin(turn) * Math.cos(up), pace * Math.sin(up), pace * Math.cos(turn) * Math.cos(up)], spin, swing);
    const start = newBall(b.p, b.v, spin, swing);
    while (!b.bounces && b.p[2] < 6) world.advance(b);
    if (i === 13) return {name: d.name, pace, ball: start, bounce: b.p};
    // The line is chosen at the stumps, so follow the ball there.
    const pitched = b.p[2]; while (b.p[2] < 0 && !b.rolling) world.advance(b);
    up += (z - pitched) * .012; turn += (line - b.p[0]) / PITCH * .8;
  }
}

const copy = b => ({...b, p: [...b.p], v: [...b.v], spin: [...b.spin]});
// Where and when the ball will reach the batter if left alone.
export function forecast(world, ball, z = -1.5) {
  const b = copy(ball); let t = 0;
  while (b.p[2] < z && t < 4) { world.advance(b); t += STEP; }
  const back = b.v[2] > 0 ? (b.p[2] - z) / b.v[2] : 0;
  return {t: t - back, at: add(b.p, b.v, -back)};
}

// Swipe up lofts it, swipe down keeps it on the ground. aim is the swipe's own direction, 0 is dead straight.
export function planShot(cast, {aim = 0, loft = true, power = 1}) {
  const y = clamp(cast.at[1], .16, 1.15);
  return {at: [cast.at[0], y, cast.at[2]], aim: clamp(aim, -.6, .6), loft: loft ? .33 : -.06, power: clamp(power, .8, 1) * (loft ? 1 : .6)};
}

// One delivery, from the bowler's hand until the ball is dead. Call step() with real time; everything inside runs at a fixed rate.
export function makeDelivery(world, thrown) {
  const ball = copy(thrown.ball), cast = forecast(world, thrown.ball);
  const d = {ball, cast, time: 0, plan: null, swungAt: null, hit: null, result: null, far: 0, distance: 0, step, swing};
  let spare = 0, after = 0;
  function swing(shot) {
    if (d.swungAt !== null || d.result) return false;
    d.swungAt = d.time + spare; d.plan = planShot(cast, shot); d.early = cast.t - LEAD - d.swungAt;      // positive: swung too soon
    return true;
  }
  const finish = (kind, runs = 0, why = '') => { d.result = {kind, runs, why}; };
  function judge() {
    const [x, y, z] = ball.p;
    if (!d.hit) {
      if (z > -.02 && z - ball.v[2] * STEP <= -.02 && Math.abs(x) < STUMPS.half + BALL.radius && y < STUMPS.height + BALL.radius) { d.bowled = true; ball.v = [ball.v[0] * .4 + (x || .1) * 3, 1.2, ball.v[2] * .35]; return finish('out', 0, 'Bowled'); }
      if (z > 1.2) finish('out', 0, 'Missed, dot ball');
      return;
    }
    d.distance = Math.max(d.distance, -z);
    if (Math.abs(x) > SIDE) return finish('out', 0, x > 0 ? 'Out over the H Block side' : 'Out over the Library side');
    if (d.stopped && d.distance > 15) return finish('runs', 2);        // off the far hoop: it can't rebound into an out
    if (z > .3) return finish('out', 0, 'Went behind, not in front');
    if (z < -ROPE) return finish('runs', d.landed ? 4 : 6);
    if (Math.hypot(ball.v[0], ball.v[2]) < .5 && ball.rolling || (after += STEP) > 14) {
      const runs = d.distance > 15 ? 2 : d.distance > 8 ? 1 : 0;
      finish(runs ? 'runs' : 'out', runs, runs ? '' : 'Dot ball');
    }
  }
  function step(dt) {
    const events = []; spare += dt;
    while (spare >= STEP) {
      spare -= STEP; const s = d.swungAt === null ? -1 : d.time - (d.swungAt + LEAD);
      let event = null;
      if (d.plan && !d.hit && !d.result && s > -LEAD - STEP && s < FOLLOW && ball.p[2] > -2.6 && ball.p[2] < .4) {
        for (let i = 0; i < FINE && !event; i++) {
          const e = world.advance(ball, STEP / FINE); if (e) events.push(e);
          event = meet(ball, d.plan, s + (i + 1) * STEP / FINE, STEP / FINE);
        }
        if (event) { d.hit = event; events.push(event); }
      } else { event = world.advance(ball); if (event) { events.push(event); if (d.hit && event.kind === 'ground') d.landed = true; if (d.hit && event.kind === 'wall') d.stopped = true; } }
      d.time += STEP;
      if (!d.result) { judge(); if (d.result) events.push({...d.result, kind: 'result'}); }
    }
    return events;
  }
  return d;
}

// The rules: six balls to hit a six. A six gives six fresh balls. A dot ball, a miss or a hit to the side is out.
export const newInnings = () => ({score: 0, sixes: 0, balls: 0, left: 6, over: ''});
export function tally(s, result) {
  const left = result.runs === 6 ? 6 : s.left - 1;
  return {score: s.score + result.runs, sixes: s.sixes + (result.runs === 6), balls: s.balls + 1, left, over: result.kind === 'out' || !result.runs ? result.why || 'Dot ball' : left ? '' : 'Six balls without a six'};
}
