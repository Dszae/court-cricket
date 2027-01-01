// The bowler after he has bowled: he reads the ball, runs, dives his hands at it, catches or stops it, and throws in.
import {COURT, ONE_HAND, RUN} from './config.js';
import {copyBall, clamp, bodyAt} from './physics.js';
export const LOOK = 1 / 80;       // looking ahead can be coarser than the game itself

export const ground = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const reachAt = y => y < 1.95 ? .85 : y < 2.45 ? .45 : -1;       // arm's length, less for a jump, nothing above that
export const EDGE = {x0: -8.5, x1: 7.9, z0: -22.3, z1: 2.6};       // the nets and the boundary stop him
export const LATE = .15;       // seconds after the meeting time when he stops waiting for a ball that slipped past him
const ROOM = .7;       // he keeps this far from the batter's middle, near enough to pick up a ball at his feet
const WAIT = 11;       // seconds after the hit when a ball nobody has picked up is dead

// Pushes a spot out of the batter's space.
const clear = (p, c, room = ROOM) => { const d = ground(p, c); return d >= room ? p : d < 1e-6 ? [c[0] + room, c[1]] : [c[0] + (p[0] - c[0]) * room / d, c[1] + (p[1] - c[1]) * room / d]; };
// Where to head now: straight there, or past the batter's side if he is in the way.
function around(p, to, c) {
  const d = [to[0] - p[0], to[1] - p[1]], k = clamp(((c[0] - p[0]) * d[0] + (c[1] - p[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1), 0, 1), close = [p[0] + d[0] * k, p[1] + d[1] * k], gap = ground(close, c);
  if (gap >= ROOM - 1e-6 || k === 0 || k === 1) return to;
  return clear(gap < .01 ? [c[0] - d[1] * .01, c[1] + d[0] * .01] : close, c, ROOM + .15);       // dead straight at him: pick a side
}

// Distance covered in t seconds from a standing start.
export const covers = (speed, t) => t <= 0 ? 0 : speed * (t - .3 * (1 - Math.exp(-t / .3)));
const face = (f, x, z, dt) => { const turn = (Math.atan2(x - f.p[0], z - f.p[1]) - f.face + 9.4248) % 6.2832 - 3.1416; f.face += clamp(turn, -11 * dt, 11 * dt); };
// Moves f one step towards goal, round the batter at man, slowing as he gets there. He looks at the ball once he is close.
export function walk(f, goal, ball, man, speed, dt) {
  const spot = clear(goal, man), away = ground(f.p, spot), aim = around(f.p, spot, man), leg = ground(f.p, aim), turn = Math.cos(Math.atan2(aim[0] - f.p[0], aim[1] - f.p[1]) - f.face), want = away > .55 ? speed * clamp(.55 + .6 * turn, .35, 1) : Math.max(0, away / .55) * speed * .6, was = f.p; f.v += clamp(want - f.v, -14 * dt, 9 * dt);       // he turns first, then runs flat out
  if (away > .05) { const k = Math.min(1, f.v * dt / (leg || 1)); f.p = clear([clamp(f.p[0] + (aim[0] - f.p[0]) * k, EDGE.x0, EDGE.x1), clamp(f.p[1] + (aim[1] - f.p[1]) * k, EDGE.z0, EDGE.z1)], man); }
  const gone = ground(f.p, was); if (gone > 1e-5) f.way = [(f.p[0] - was[0]) / gone, (f.p[1] - was[1]) / gone];
  f.v = Math.min(f.v, gone / dt + 9 * dt);       // held up by a net, he stops instead of running on the spot
  if (away > .4) face(f, aim[0], aim[1], dt); else face(f, ball[0], ball[1], dt);
  return aim !== spot;       // true while going round the batter
}
// With nowhere to go he doesn't stop dead: he runs on the way he was going and brakes.
export function coast(f, man, dt, brake = 12) {
  f.v = Math.max(0, f.v - brake * dt); if (f.v && f.way) f.p = clear([clamp(f.p[0] + f.way[0] * f.v * dt, EDGE.x0, EDGE.x1), clamp(f.p[1] + f.way[1] * f.v * dt, EDGE.z0, EDGE.z1)], man);
}
// Where the ball will be over the next seconds, if nobody touches it.
export function foresee(world, d) {
  const b = copyBall(d.ball), path = []; let landed = d.landed || d.touched;
  for (let i = 0; i < 7 / LOOK; i++) {
    const e = world.advance(b, LOOK); if (e) landed = true;
    if (i % 2) path.push({t: (i + 1) * LOOK, p: [b.p[0], b.p[2]], y: b.p[1], landed, bounces: b.bounces, speed: Math.hypot(...b.v)});
    if (b.p[2] < -COURT.front || b.rolling && Math.hypot(b.v[0], b.v[2]) < .05) break;
  }
  return path;
}
// The first place he can meet that path. spare: metres in hand. Below 0 he can't, and gets the last point.
export function intercept(f, path, speed, wait) {
  for (const q of path) { const reach = reachAt(q.y); if (reach < 0) continue; const spare = covers(speed, q.t - wait) + reach - ground(f.p, q.p); if (spare >= 0) return {...q, spare}; }
  const last = path[path.length - 1]; return last ? {...last, spare: -1} : null;
}
// How likely he is to hold a catch: harder with the ball's speed, easier with time to settle under it.
export const sureness = (goal, hands) => clamp(.5 + goal.t * .35 + goal.spare * .25 - Math.max(0, goal.speed - 13) * .035, .08, .98) * hands;

export function makeFielder(world, skill, random = Math.random) {
  const f = {p: [.55, -16.4], v: 0, face: 0, mode: 'watch', goal: null, hands: null, gap: 9, start, rethink, step, judge, thrownAt: null};
  let ready = 0, base = 0;
  function rethink(d) {
    if (f.mode === 'got' || f.mode === 'drop') return;
    const best = intercept(f, foresee(world, d), skill.speed, Math.max(0, ready - d.time)); if (!best) return;
    f.goal = best; f.mode = 'chase'; f.due = d.time + best.t; f.oneHand = f.luck < ONE_HAND && best.bounces === 1 && !d.touched;       // decided early, so he reaches with one hand
    f.sure = sureness(best, skill.hands);
  }
  function start(d) { ready = d.time + skill.react; base = d.time; f.luck = random(); rethink(d); }
  function step(d, dt) {
    const [hip] = bodyAt(d.plan, d.moment()), man = [hip[0], hip[2]]; if (f.mode === 'got') return coast(f, man, dt);
    if (f.mode !== 'chase' || !f.goal) return;
    const to = [d.ball.p[0], d.ball.p[2]], near = ground(f.p, to);
    // If he was too late, or going round the batter made him so, he goes after the ball itself.
    const goal = d.time > f.due + (f.goal.spare < 0 || f.detour ? 0 : LATE) ? to : f.goal.p;
    if (d.time > ready) f.detour = walk(f, goal, to, man, skill.speed, dt) || f.detour;
    f.gap = near; const y = d.ball.p[1];
    if (d.result) { if (near < .8 && y < 1.3) { f.mode = 'got'; f.gotAt = d.time; d.held = true; } return; }       // tidying up after a boundary
    if (d.time - d.hitAt < .12 || near > Math.min(reachAt(y), .8)) return;
    if (!d.landed && !d.touched) {
      if (f.luck < f.sure) { f.mode = 'got'; f.gotAt = d.time; d.caught = d.held = true; }
      else { f.mode = 'drop'; f.dropped = true; d.touched = true; d.ball.v = [d.ball.v[0] * .18 + (f.luck - .5) * 3, 1.2, d.ball.v[2] * .15]; d.ball.spin = [0, 0, 0]; f.mode = 'chase'; ready = d.time + .55; f.luck = 1; rethink(d); }
    } else if (near < .75) { f.mode = 'got'; f.gotAt = d.time; d.held = true; f.oneHand &&= d.ball.bounces === 1 && !d.ball.rolling && !d.touched; d.caught = f.oneHand; }
  }
  // Runs are what the batters can finish before the ball is back at the stumps.
  function judge(d) {
    if (d.caught) return {kind: 'out', runs: 0, why: f.oneHand ? 'One drop, one hand' : 'Caught by the bowler', how: 'caught'};
    const time = f.mode === 'got' ? f.gotAt : null;
    // A ball that has stopped beyond the fences, where he can't go, is dead and worth what waiting for it would give.
    const [x, , z] = d.ball.p, past = ground([x, z], [clamp(x, EDGE.x0, EDGE.x1), clamp(z, EDGE.z0, EDGE.z1)]);
    const lost = time === null && d.ball.rolling && past > (Math.hypot(...d.ball.v) < .3 ? .75 : 7);       // beyond the buildings' faces it isn't coming back
    if (time === null && !lost && d.time - base < WAIT) return null;
    const p = f.p, home = Math.min(Math.hypot(p[0], p[1]), Math.hypot(p[0], p[1] + COURT.pitch)), back = (lost ? WAIT : (time ?? d.time) - base) + (home > 2 ? RUN.release : 0) + home / RUN.throwing;
    const runs = d.far < 5 ? 0 : Math.min(d.ball.p[2] > 0 ? 1 : RUN.most, Math.floor(back / RUN.single));       // nobody runs for a ball dropped at their feet
    return runs ? {kind: 'runs', runs, why: '', how: 'fielded'} : {kind: 'dot', runs: 0, why: 'Fielded, no run', how: d.plan.defend ? 'defended' : d.hit.edged ? 'edged' : 'fielded'};
  }
  return f;
}
