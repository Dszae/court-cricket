// A whole side in the field, and two batters who really run. It answers the same questions as the lone bowler in fielder.js.
// Runs are what the batters complete, throws fly like any other ball, and a run out needs the stumps broken with nobody home.
import {AIR, BALL, BETWEEN as B, COURT, ONE_HAND, RUN, STUMPS} from './config.js';
import {bodyAt, clamp, knock} from './physics.js';
import {EDGE, LATE, coast, foresee, ground, intercept, reachAt, sureness, walk} from './fielder.js';

export const RUNWAY = COURT.pitch - 2 * COURT.crease;       // from crease to crease
const WAIT = 11, ENDS = {near: [0, .8], far: [0, -COURT.pitch - .8]}, STUMP = {near: 0, far: -COURT.pitch};
// Where they stand. The straight line is the only boundary, so that is what a careful captain guards.
export const FIELDS = {
  balanced: {name: 'Balanced', spots: {cover: [6.4, -7.5], midwicket: [-6.8, -8], 'long on': [-3.4, -20.8]}}, attack: {name: 'Attack', spots: {slip: [1.75, 2.3], cover: [4.6, -5], midwicket: [-5.2, -5.5]}}, defend: {name: 'Defend', spots: {'long off': [4.4, -20.9], midwicket: [-6.6, -11], 'long on': [-3.6, -20.9]}},
};
// names: the bowler, the keeper, then the others. auto: the batters judge their own runs. margin: seconds in hand they want.
export function makeTeam(world, {skill, random = Math.random, setting = 'balanced', names = [], auto = true, margin = B.margin, rules = {}}) {
  const at = {bowler: [.55, -16.4], keeper: [.35, 1.9], ...FIELDS[setting].spots};
  const men = Object.entries(at).map(([role, p], i) => ({role, name: names[i] || role, p: [...p], home: [...p], v: 0, face: Math.atan2(-p[0], -1.4 - p[1]), mode: 'watch', goal: null, gap: 9, ready: 0, luck: 1, low: 1}));
  const t = {team: true, men, ran: 0, holder: null, out: null, running: false, back: false, asked: null, runners: [{at: 0, v: 0, dir: 0}, {at: RUNWAY, v: 0, dir: 0}], start, rethink, step, judge, call, luck: .5}, [bowler, keeper] = men, [striker, other] = t.runners;
  let base = 0, rested = 0, awaiting = Infinity, quiet = 0, was = null, dropped = false;
  const near = (a, b) => ground(a, b) < 1.7, pickup = () => B.pickup * (1.35 - skill.hands * .5);

  function start(d) { base = d.time; rested = d.time + B.start; for (const m of men) { m.ready = Math.max(m.ready, d.time + (m === keeper ? d.from === 'bat' ? skill.react * .35 : 0 : skill.react)); m.luck = random(); } t.luck = men[0].luck; rethink(d); }
  // One man goes for the ball, one to each set of stumps, and the rest back up.
  function rethink(d) {
    if (t.holder || d.time < awaiting && awaiting < Infinity) return;
    const path = foresee(world, d); for (const m of men) m.meet = intercept(m, path, skill.speed, Math.max(0, m.ready - d.time));
    const able = men.filter(m => m.meet?.spare >= 0), end = path[path.length - 1]; if (!end) return;
    const chaser = able.length ? able.reduce((a, b) => b.meet.t < a.meet.t ? b : a) : men.reduce((a, b) => ground(b.p, end.p) < ground(a.p, end.p) ? b : a), free = men.filter(m => m !== chaser), closest = (e, list) => list.reduce((a, b) => ground(b.p, ENDS[e]) < ground(a.p, ENDS[e]) ? b : a);
    t.chaser = chaser; chaser.mode = 'chase'; chaser.goal = chaser.meet; chaser.due = d.time + chaser.meet.t; chaser.detour = false; chaser.oneHand = !!rules.oneHand && chaser.luck < ONE_HAND && chaser.meet.bounces === 1 && !d.touched && d.from === 'bat';
    t.near = chaser === keeper ? closest('near', free) : keeper; const rest = free.filter(m => m !== t.near); t.far = chaser === bowler || t.near === bowler ? closest('far', rest) : bowler;
    for (const m of free) { m.mode = 'cover'; m.goal = null; m.oneHand = false; }
  }
  function take(m, d, events) { t.holder = m; t.chaser = null; awaiting = Infinity; m.mode = 'got'; m.gotAt = d.time; m.goal = null; d.held = d.handled = true; events.push({kind: 'gather', at: [m.p[0], 1, m.p[1]]}); }
  function fumble(m, d) { d.touched = d.handled = true; d.ball.v = [d.ball.v[0] * .2 + (m.luck - .5) * 3, 1.2, d.ball.v[2] * .18]; d.ball.spin = [0, 0, 0]; m.ready = d.time + .6; m.luck = random(); awaiting = Infinity; rethink(d); }

  // ---- Running ----
  const home = (r, end) => end === 'near' ? r.at <= (r.dir < 0 ? B.ground : .02) : r.at >= RUNWAY - (r.dir > 0 ? B.ground : .02);
  const left = (r, dir) => { const way = dir > 0 ? RUNWAY - r.at : r.at, v = dir === r.dir ? r.v : 0; return Math.max(0, way - B.ground) / B.speed + (B.speed - v) / (2 * B.push); };
  // Seconds until the ball could be at an end.
  function back(d, end) {
    const m = t.holder || t.chaser; if (!m) return awaiting < Infinity ? Math.max(0, awaiting - d.time - .4) : 1; const goal = t.holder ? {t: 0, p: m.p, spare: 0} : m.goal, wait = t.holder ? Math.max(0, m.gotAt + pickup() - d.time) : Math.max(0, m.due - d.time) + pickup() + (goal.spare < 0 ? 1.2 : 0), far = ground(goal.p, ENDS[end]);
    return near(goal.p, ENDS[end]) ? wait * .5 + B.stump : wait + far / (RUN.throwing * (.75 + skill.hands * .25)) + B.stump;
  }
  function slack(d) { const dir = striker.at < RUNWAY / 2 ? 1 : -1, ends = {far: dir > 0 ? striker : other, near: dir > 0 ? other : striker}; return Math.min(back(d, 'near') - left(ends.near, -1), back(d, 'far') - left(ends.far, 1)); }
  // The player's call: true to run, false to send the batters back.
  function call(yes) { if (yes) t.asked = true; else { t.asked = null; if (t.running && !t.back && Math.abs(striker.at - (striker.dir > 0 ? 0 : RUNWAY)) < RUNWAY * .45) { t.back = true; for (const r of t.runners) { r.dir = -r.dir; r.v = 0; } } } }
  function go() { t.running = true; t.back = false; t.asked = null; const dir = striker.at < RUNWAY / 2 ? 1 : -1; striker.dir = dir; other.dir = -dir; }
  function run(d, dt) {
    if (d.live === null) { striker.at = d.out(); other.at = RUNWAY - B.backing * clamp(d.time / .6, 0, 1); return; }
    if (t.running) {
      let arrived = 0;
      for (const r of t.runners) { if (!r.dir) { arrived++; continue; } r.v = Math.min(B.speed, r.v + B.push * dt); r.at = clamp(r.at + r.dir * r.v * dt, 0, RUNWAY); if (r.dir > 0 ? r.at >= RUNWAY : r.at <= 0) { r.dir = r.v = 0; arrived++; } }
      if (arrived === 2) { t.running = false; if (!t.back) t.ran++; rested = d.time + B.turn; }
      return;
    }
    if (d.result) return; const idle = d.time > rested && !d.caught && !(d.from === 'legBye' && !d.plan) && t.ran < RUN.most && !t.out;
    if (idle && (t.asked || auto && t.asked !== false && d.far > 2.5 && slack(d) > margin)) return go();
    // Whoever has wandered goes back behind his line.
    striker.at = t.ran % 2 ? striker.at : Math.min(striker.at, d.out()); const o = t.ran % 2 ? 0 : RUNWAY; other.at += clamp(o - other.at, -3 * dt, 3 * dt);
  }
  // Breaks the stumps at one end. hits: what a ball did to them, and nothing if a glove took the bails off. Out if neither batter is home there: the one nearer to it goes, Law 38.
  function smash(end, d, events, hits) { events.push({kind: 'stumps', end, hits}); if (d.result || t.out || t.runners.some(r => home(r, end))) return; const gap = r => end === 'near' ? r.at : RUNWAY - r.at; t.out = {how: 'runout', who: gap(striker) < gap(other) ? 'striker' : 'other', end, by: t.holder?.name || t.thrower?.name}; }

  function hurl(m, end, d) {
    const aim = [(random() - .5) * .1, .42, STUMP[end]], from = [m.p[0] + Math.sin(m.face) * .3, 1.75, m.p[1] + Math.cos(m.face) * .3], flat = Math.hypot(aim[0] - from[0], aim[2] - from[2]), speed = RUN.throwing * (.75 + skill.hands * .25), time = flat / speed, off = (random() + random() - 1) * .075 * (1.35 - skill.hands), a = Math.atan2(aim[0] - from[0], aim[2] - from[2]) + off;
    d.ball.p = from; d.ball.v = [Math.sin(a) * speed, (aim[1] - from[1]) / time + AIR.gravity * time / 2 + (random() - .5) * .8, Math.cos(a) * speed]; d.ball.spin = [0, 0, 0]; d.ball.rolling = false; d.ball.bounces = 1; d.ball.swing = 0;
    d.held = false; d.thrownIn = true; t.holder = null; t.thrower = m; m.mode = 'cover'; m.ready = d.time + .9; m.threw = d.time; m.windup = undefined; awaiting = d.time + time + .4; const r = t[end] === m || !t[end] ? men.filter(q => q !== m).reduce((a_, b) => ground(b.p, ENDS[end]) < ground(a_.p, ENDS[end]) ? b : a_) : t[end]; t[end] = r; r.mode = 'chase'; r.goal = {p: ENDS[end], y: .8, t: time, spare: 1, speed}; r.due = d.time + time; r.ready = Math.min(r.ready, d.time); r.luck = random();
  }
  function step(d, dt, events = []) {
    run(d, dt); const ball = d.ball.p, spot = [ball[0], ball[2]], [hip] = bodyAt(d.plan, d.moment()), man = t.running || t.ran || d.live === null ? [9, 9] : [hip[0], hip[2]];
    if (d.live === null) {       // the keeper lines up with the ball
      const v = d.ball.v, reach = v[2] > 1 ? clamp(ball[0] + v[0] * (1.9 - ball[2]) / v[2], -1.3, 1.5) : keeper.p[0], gap = d.time > .25 ? reach - keeper.p[0] : 0; keeper.v = Math.min(2.6, Math.abs(gap) * 6); keeper.p[0] += clamp(gap, -keeper.v * dt, keeper.v * dt); was = [...ball]; return;
    }
    if (d.result && d.result.kind !== 'out') {       // the ball is dead: the nearest man fetches it, the rest stroll back to their places
      t.over ??= d.time; const inside = ball[0] > EDGE.x0 - .6 && ball[0] < EDGE.x1 + .6 && ball[2] > EDGE.z0 - .6, keen = !d.held && inside ? men.reduce((a, b) => ground(b.p, spot) < ground(a.p, spot) ? b : a) : null;
      for (const m of men) { m.gap = ground(m.p, spot); if (m === keen) { walk(m, spot, spot, man, 3.6, dt); if (m.gap < .8 && ball[1] < 1.3) take(m, d, events); } else if (d.time - t.over > .5) { m.mode = 'rest'; walk(m, m.home, [0, -9], man, 1.4, dt); } else coast(m, man, dt); }
      return;
    }
    for (const m of men) {
      m.gap = ground(m.p, spot); if (m === t.holder) { coast(m, man, dt); if (d.time - m.gotAt > .15 && t.running && !d.caught) { const to = ENDS[worst(d)]; m.face += clamp((Math.atan2(to[0] - m.p[0], to[1] - m.p[1]) - m.face + 9.4248) % 6.2832 - 3.1416, -9 * dt, 9 * dt); } continue; }
      if (d.time < m.ready || d.result?.kind === 'out') { coast(m, man, dt); continue; }
      if (m === t.chaser) m.detour = walk(m, d.time > m.due + (m.goal.spare < 0 || m.detour ? 0 : LATE) ? spot : m.goal.p, spot, man, skill.speed, dt) || m.detour;
      else if (!t.chaser && m !== t.near && m !== t.far) coast(m, man, dt);
      else { const post = m === t.near ? ENDS.near : m === t.far ? ENDS.far : t.chaser?.goal ? [m.p[0] + (t.chaser.goal.p[0] - m.p[0]) * .35, m.p[1] + (t.chaser.goal.p[1] - m.p[1]) * .35] : m.p; walk(m, post, spot, man, skill.speed * (m === t.near || m === t.far ? 1 : .55), dt); }
    }
    if (d.result) return;
    if (t.holder) return hold(d, events);
    // A throw or a deflection onto either set of stumps.
    if (d.handled && was && !(d.time < quiet)) for (const end of ['near', 'far']) { const z = STUMP[end]; if ((was[2] - z) * (ball[2] - z) <= 0 && was[2] !== ball[2] && Math.abs(ball[0]) < STUMPS.half + BALL.radius && ball[1] < STUMPS.height + BALL.radius) { quiet = d.time + .4; smash(end, d, events, knock(d.ball, z)); awaiting = Infinity; rethink(d); break; } }       // quiet: the ball may spin back over the same line
    was = [...d.ball.p]; if (d.time > awaiting) { awaiting = Infinity; rethink(d); }
    if (d.hit && d.time - d.hitAt < .12) return;
    const flying = !d.landed && !d.touched && d.from === 'bat';
    for (const m of men) {
      if (d.time < m.ready || m.gap > Math.min(reachAt(ball[1]), .85) || m === t.thrower && d.time - m.threw < .9) continue;
      if (flying) { const sure = sureness(m.meet || {t: .2, spare: 0, speed: 20}, skill.hands) + (m === keeper ? .15 : 0); if (m.luck < sure) { take(m, d, events); if (!d.safe) { d.caught = true; t.catcher = m; } } else { t.dropped = dropped = true; events.push({kind: 'drop'}); fumble(m, d); } return; }
      const fast = Math.hypot(d.ball.v[0], d.ball.v[2]), one = m.oneHand && d.ball.bounces === 1 && !d.ball.rolling && !d.touched && !d.handled; if (!one && fast > 9 && m.luck > .8 + skill.hands * .19) { fumble(m, d); return; }
      take(m, d, events); if (one && !d.safe) { d.caught = true; t.catcher = m; } return;
    }
  }
  const worst = d => { const gap = end => { const dir = striker.dir || 1, r = (end === 'far') === dir > 0 ? striker : other; return left(r, end === 'far' ? 1 : -1) - ground((t.holder || t.chaser).p, ENDS[end]) / RUN.throwing; }; return gap('near') > gap('far') ? 'near' : 'far'; };
  // What to do with the ball in hand: break the stumps, run it in, or throw.
  function hold(d, events) {
    const m = t.holder, age = d.time - m.gotAt; m.windup = undefined; if (d.caught || t.out) return;
    if (d.from === 'bye' && m === keeper && !t.running && !t.ran && d.charge && near(m.p, ENDS.near) && age > .12 + (1 - skill.hands) * .5) { if (d.out() > .55 && !t.tried) { events.push({kind: 'stumps', end: 'near'}); t.out = {how: 'stumped', who: 'striker', end: 'near', by: m.name}; } t.tried = true; return; }
    if (!t.running) return; const end = worst(d);
    if (near(m.p, ENDS[end])) { if (age > B.stump && !t.smashed) { t.smashed = d.time; smash(end, d, events); } return; }
    m.windup = age - pickup();       // below 0: the seconds until he lets go, for his arm and feet
    if (age > pickup() && !t.smashed) { events.push({kind: 'throw', at: [m.p[0], 1.7, m.p[1]]}); hurl(m, end, d); }
  }
  function judge(d) {
    const end = (kind, runs, why, how, more = {}) => ({kind, runs, why, how, more: {ran: t.ran, ...more}});
    if (d.caught) return end('out', 0, t.catcher.oneHand ? 'One drop, one hand' : t.catcher === keeper ? 'Caught behind' : t.catcher === bowler ? 'Caught and bowled' : `Caught at ${t.catcher.role}`, 'caught', {out: {how: 'caught', who: 'striker', end: 'near', by: t.catcher.name}});
    if (t.out) return end('out', t.ran, t.out.how === 'stumped' ? 'Stumped' : 'Run out', t.out.how, {out: t.out});
    const [x, , z] = d.ball.p, past = ground([x, z], [clamp(x, EDGE.x0, EDGE.x1), clamp(z, EDGE.z0, EDGE.z1)]), lost = !t.holder && d.ball.rolling && past > (Math.hypot(...d.ball.v) < .3 ? .75 : 7);
    if (t.running || !(t.holder ? d.time - t.holder.gotAt > .4 : lost && t.ran === RUN.most || d.time - base > (lost ? 5 : WAIT))) return null;
    const wide = d.wide && !d.hit, why = t.ran ? '' : wide ? 'Wide ball' : d.from === 'bye' ? d.swungAt === null ? 'Left alone' : 'Missed' : d.from === 'legBye' ? 'Hit the body' : 'Fielded, no run';
    return end(wide ? 'wide' : t.ran ? 'runs' : 'dot', t.ran, why, d.from !== 'bat' ? t.ran ? d.from : '' : d.plan?.defend ? 'defended' : d.hit?.edged ? 'edged' : 'fielded');
  }
  t.keeper = keeper; t.wasDropped = () => dropped; return t;
}
