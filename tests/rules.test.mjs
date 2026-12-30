import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeWorld, newBall, bowl, makeDelivery, forecast, batAt, planShot, bodyAt, size, STEP} from '../src/physics.js';
import {makeFielder} from '../src/fielder.js';
import {Batter} from '../src/people.js';
import {BALL, COURT, DELIVERIES, LEVELS, SWING, TIMING} from '../src/config.js';
import {MODES, judgeTiming, needed, newInnings, overs, tally} from '../src/scoring.js';
import {ACHIEVEMENTS, SETTINGS, board, empty, record, repair} from '../src/career.js';

// A court like the real one: far backboard, side walls, and the fence behind the batter.
const board_ = {a: [-.88, -21.6], b: [.88, -21.6], bottom: 2.81, top: 3.91, bounce: .55, kind: 'board'}, wall = (x0, z0, x1, z1) => ({a: [x0, z0], b: [x1, z1], top: 8, bounce: .45, kind: 'wall'});
const plain = makeWorld({walls: [board_, wall(-10, 5, -10, -30), wall(10, 5, 10, -30), wall(-10, 5.3, 10, 5.3)]}), deg = Math.PI / 180;
let seed = 5; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, many = (n, f) => Array.from({length: n}, f);
// Bowls one ball. late is the timing error in seconds; null means no shot.
function ball(late, shot = {}, {level = 'intermediate', type, frame = 1 / 60, field = true, world = plain} = {}) {
  const l = LEVELS[level], d = makeDelivery(world, bowl(random, {level: l, type}), {level: l, rules: {wides: true}, field: field ? makeFielder(world, l.field, random) : null}); let results = 0;
  for (let i = 0; !d.result && i < 20 / frame; i++) { if (late !== null && d.swungAt === null && d.time >= d.ideal.t - SWING.lead + late) d.swing({loft: true, ...shot}, d.ideal.t - SWING.lead + late); results += d.step(frame).filter(e => e.kind === 'result').length; }
  assert.equal(results, 1, 'every ball gives exactly one result'); return d;
}

test('a well timed straight loft is six, and a ground shot never is', () => { assert.ok(many(30, () => ball(0)).filter(d => d.result.runs === 6).length >= 28); assert.ok(many(30, () => ball(0, {loft: false, aim: 9 * deg})).every(d => d.result.runs !== 6)); });
test('a hit onto either backboard is six, the post under it is not', () => {
  const real = makeWorld(JSON.parse(readFileSync(new URL('../assets/court/court.json', import.meta.url))));
  const hit = (p, v, bounced = false) => { const d = makeDelivery(real, bowl(() => .5)); Object.assign(d, {hit: {edged: false}, hitAt: 0, landed: bounced}); Object.assign(d.ball, {p, v, spin: [0, 0, 0], swing: 0}); for (let i = 0; !d.result && i < 5000; i++) d.step(STEP); return d; };
  for (const d of [hit([0, 3.4, -20], [0, 0, -15]), hit([0, 3.4, -20], [0, 0, -15], true), hit([0, 3.4, .5], [0, 1, 10])]) { assert.ok(d.glass); assert.deepEqual([d.result.kind, d.result.runs, d.result.why], ['runs', 6, 'Off the backboard']); }
  const post = hit([0, 1.5, 2.5], [0, 0, 12]); assert.ok(post.touched && !post.glass && post.result.runs !== 6);
});
test('ground shots into the gap beat the bowler, and straight at him do not', () => { assert.ok(many(40, () => ball(0, {loft: false, aim: 10 * deg})).filter(d => d.result.runs === 4).length > 24); assert.ok(many(30, () => ball(0, {loft: false})).every(d => d.result.how === 'fielded')); });
test('a hit over the Library or H Block is out, one towards them is not', () => {
  const real = makeWorld(JSON.parse(readFileSync(new URL('../assets/court/court.json', import.meta.url))));
  for (const [sign, name] of [[-1, 'Over the Library'], [1, 'Over H Block']]) {
    const all = many(600, () => ball((random() - .5) * .06, {aim: sign * (.3 + random() * .5), loft: random() > .2}, {world: real, level: 'expert'})), over = all.filter(d => d.result.how === 'side'), wide = all.filter(d => Math.abs(d.ball.p[0]) > COURT.side && !d.hit?.edged && d.result.how !== 'side');
    assert.ok(over.length > 5, `${over.length} over`); for (const d of over) { assert.equal(d.result.kind, 'out'); assert.equal(d.result.why, name); assert.ok(d.ball.p[1] > 7.5 && !d.landed && !d.touched); }
    assert.ok(wide.length > 100, `${wide.length} wide`); for (const d of wide) assert.ok(d.result.kind !== 'out' || d.caught, d.result.why);
  }
});
test('a ball that bounces before the side line is not out', () => { const all = many(30, () => ball(0, {aim: 70 * deg, loft: false}, {type: 'good'})); assert.ok(all.filter(d => d.landed && d.result.how === 'side').length === 0); assert.ok(all.some(d => d.result.kind !== 'out')); });
test('a ball that goes behind the batter is not out for going there', () => {
  let behind = 0; for (let i = 0; i < 300; i++) { const d = ball((random() - .5) * .22, {aim: (random() - .5) * 2.8, loft: random() > .5}); if (d.hit && d.ball.p[2] > .5) { behind++; assert.ok(d.result.kind !== 'out' || ['side', 'caught'].includes(d.result.how), d.result.why); } } assert.ok(behind > 5, `${behind} went behind`);
});
test('the bowler catches some mistimed shots and drops some', () => { const all = many(150, () => ball(-.075, {loft: false})), caught = all.filter(d => d.result.how === 'caught').length; assert.ok(caught > 20 && caught < 140, `${caught} caught`); });
test('a catch needs the ball in the air and in reach', () => { for (let i = 0; i < 150; i++) { const l = LEVELS.expert, f = makeFielder(plain, l.field, random), d = makeDelivery(plain, bowl(random, {level: l}), {level: l, field: f}); while (!d.result) { if (d.time >= d.ideal.t - .22 && d.swungAt === null) d.swing({loft: false}); d.step(STEP); } if (d.caught) { assert.ok(!d.touched && (f.oneHand ? d.ball.bounces === 1 : !d.landed)); assert.ok(Math.hypot(d.ball.p[0] - f.p[0], d.ball.p[2] - f.p[1]) < .95 && d.ball.p[1] < 2.5); } } });
test('one drop, one hand is out, but rarely', () => { const all = many(800, () => ball(0, {loft: false, aim: (random() - .5) * .3})), out = all.filter(d => d.result.why === 'One drop, one hand'); assert.ok(out.length > 0 && out.length < 40, `${out.length} of 800`); for (const d of out) assert.ok(d.result.kind === 'out' && d.caught && d.ball.bounces === 1 && !d.touched); });
test('defending is not out in the Six Challenge', () => { const all = many(100, () => ball(0, {defend: true})), dots = all.filter(d => d.hit && d.result.kind === 'dot'); assert.ok(dots.length > 20); for (const d of dots) { const s = tally(newInnings(), d.result); assert.ok(!s.over && !s.wickets && s.left === 5); } });
test('an edge is out only when caught', () => {
  const all = many(800, () => ball((random() - .5) * .22, {aim: (random() - .5) * 2.4, loft: random() > .5})).filter(d => d.hit?.edged), wide = all.filter(d => Math.abs(d.ball.p[0]) > COURT.side), dots = all.filter(d => d.result.how === 'edged'); assert.ok(wide.length > 5 && dots.length > 5, `${wide.length} wide, ${dots.length} dots`); for (const d of all) if (d.result.how !== 'caught') { const s = tally(newInnings(), d.result); assert.ok(!s.over && !s.wickets, d.result.why); }
});
test('a ball lost beyond the fences ends soon', () => { const world = makeWorld(JSON.parse(readFileSync(new URL('../assets/court/court.json', import.meta.url)))), lost = many(600, () => ball((random() - .5) * .22, {aim: (random() - .5) * 2.4, loft: random() > .5}, {world})).filter(d => d.result.how === 'fielded' && !d.held && Math.abs(d.ball.p[0]) > 9.4); assert.ok(lost.length > 20, `${lost.length} lost`); for (const d of lost) assert.ok(d.result.runs && d.time - d.hitAt < 9, `${d.time - d.hitAt} s`); });
test('in the Six Challenge a hit ball is out only by a catch or over a roof', () => {
  const all = many(800, () => ball((random() - .5) * .16, {aim: (random() - .5) * 1.2, loft: random() > .7})).filter(d => d.hit); assert.ok(all.filter(d => d.result.kind === 'dot' && d.ball.bounces > 1).length > 10);
  for (const d of all) { const s = tally(newInnings(), d.result); if (s.wickets) assert.ok(d.result.how === 'side' || d.result.how === 'caught' && d.ball.bounces <= 1, `${d.result.why} after ${d.ball.bounces}`); }
});
test('the bowler never runs faster than his level allows', () => { const l = LEVELS.beginner, f = makeFielder(plain, l.field, random), d = makeDelivery(plain, bowl(random, {level: l}), {level: l, field: f}); while (!d.result) { if (d.time >= d.ideal.t - SWING.lead) d.swing({loft: false, aim: .5}); const was = [...f.p]; d.step(STEP); assert.ok(Math.hypot(f.p[0] - was[0], f.p[1] - was[1]) <= l.field.speed * STEP * 1.01); } });
test('the frame rate does not change what happens', () => { for (let i = 0; i < 12; i++) { const s = seed, late = (i - 6) * .012, run = frame => { seed = s; const d = ball(late, {aim: i * .05}, {frame}); return [d.result.kind, d.result.runs, d.hit?.speed || 0]; }, a = run(1 / 30); for (const f of [1 / 60, 1 / 144]) { const b = run(f); assert.deepEqual(b.slice(0, 2), a.slice(0, 2)); assert.ok(Math.abs(a[2] - b[2]) < .4, `${a[2]} ${b[2]}`); } } });
test('each delivery pitches where it should, and they differ', () => {
  const l = {...LEVELS.intermediate, scatter: 0}; for (const [k, d] of Object.entries(DELIVERIES)) for (let i = 0; i < 6; i++) {
    const t = bowl(random, {level: l, type: k}), b = {...t.ball, p: [...t.ball.p], v: [...t.ball.v], spin: [...t.ball.spin]}; let first = null; while (b.p[2] < -.05) { plain.advance(b); if (b.bounces && first === null) first = -b.p[2]; }
    if (d.length) assert.ok(first > d.length[0] - .35 && first < d.length[1] + .35, `${k} pitched at ${first}`); else assert.ok(first === null || first < 1.2, `${k} bounced`); assert.ok(Math.abs(b.p[0]) < .45, `${k} line ${b.p[0]}`);
  }
  const turn = k => { const b = bowl(random, {level: l, type: k}).ball; let was = 0; while (!b.bounces) { was = b.v[0]; plain.advance(b); } return b.v[0] - was; }; assert.ok(turn('legbreak') > .4 && turn('offbreak') < -.4, `${turn('legbreak')} ${turn('offbreak')}`);
  const height = k => forecast(bowl(random, {level: l, type: k}).ball, 0).at[1]; assert.ok(height('bouncer') > .85 && height('short') > height('good') && height('good') > height('yorker') + .15, `${['bouncer', 'short', 'good', 'yorker'].map(height)}`);
});
test('physics: energy only falls, spin follows friction, nothing passes through the backboard', () => {
  const b = newBall([0, 3, -5], [2, 0, -6]), energy = () => .5 * dot2(b.v) + 9.81 * b.p[1]; const dot2 = v => v[0] ** 2 + v[1] ** 2 + v[2] ** 2; let e = energy(); for (let i = 0; i < 2400; i++) { plain.advance(b); const now = energy(); assert.ok(now <= e + .03); e = now; assert.ok(b.p[1] > BALL.radius - .001); } assert.ok(b.rolling); assert.ok(Math.abs(b.spin[0] - b.v[2] / BALL.radius) < 1e-6);
  for (const v of [8, 20, 45]) { const c = newBall([0, 3.4, -20], [0, 0, -v]); let hit = null; for (let i = 0; i < 200 && !hit; i++) hit = plain.advance(c); assert.equal(hit?.what, 'board', `at ${v} m/s`); assert.ok(c.v[2] > 0); }
});
test('the bat moves without jumps, and different swipes are different shots', () => {
  const t = bowl(random, {type: 'good'}).ball, names = new Set(); for (const shot of [{}, {loft: false}, {aim: .4, loft: false}, {aim: 1, loft: false}, {aim: 1.45, loft: false}, {aim: -.35, loft: false}, {aim: -.6, loft: false}, {aim: -1.1, loft: false}, {defend: true}]) {
    const p = planShot(t, shot); names.add(p.name); let last = null; for (let s = -SWING.lead; s <= SWING.follow; s += .002) { const b = batAt(p, s), tip = b.hands.map((v, i) => v + b.down[i] * .72); assert.ok(Math.abs(size(b.down) - 1) < .02 && Math.abs(size(b.face) - 1) < .02); if (last) assert.ok(Math.hypot(...tip.map((v, i) => v - last[i])) < .12, `${p.name} jumps at ${s}`); last = tip; }
  } assert.ok(names.size >= 8, [...names].join());
});
test('a defended ball comes back off the bat, never through it', () => {
  for (const d of many(80, () => ball(0, {defend: true}, {field: false}))) if (d.hit && !d.hit.edged) assert.ok(d.ball.p[2] < d.hit.at[2] + .1, `ended at ${d.ball.p[2]}, met at ${d.hit.at[2]}`);
});
test('the ball stops at the batter\'s body, and that ball still ends', () => {
  const thrown = {ball: newBall([-.45, .6, -8], [0, 1.9, 20])}, d = makeDelivery(plain, thrown, {}); let after = null; for (let i = 0; i < 1000 && !d.result; i++) if (d.step(STEP).some(e => e.kind === 'body')) after ??= d.ball.v[2];
  assert.equal(d.result.why, 'Hit the body'); assert.ok(after !== null && after < 10, `went on at ${after} m/s`);
});
test('the body the ball hits is the body on the screen', () => {
  const file = readFileSync(new URL('../assets/players/batter.bin', import.meta.url)), man = new Batter(JSON.parse(readFileSync(new URL('../assets/players/batter.json', import.meta.url))), file.buffer.slice(file.byteOffset, file.byteOffset + file.length), null); man.lift = 1;
  for (const shot of [null, {}, {loft: false}, {aim: 1.1}, {aim: -1.1}, {defend: true}]) {
    const d = makeDelivery(plain, bowl(() => .5, {type: 'good'}), {}); d.time = d.ideal.t - SWING.lead; if (shot) { d.swing(shot); d.time = d.swungAt + d.plan.lead; } man.update(1, 0, {ready: true, delivery: d, watch: [0, 1, -5]});
    const body = bodyAt(d.plan, d.moment()); for (const [i, name] of [[0, 'Hips'], [1, 'Neck'], [3, 'LeftLeg'], [5, 'RightLeg']]) { const gap = Math.hypot(...man.rig.at(name).slice(0, 3).map((v, k) => v - body[i][k])); assert.ok(gap < .16, `${JSON.stringify(shot)} ${name} is ${gap.toFixed(2)} m off`); }
  }
});
test('the bowler goes round the batter, not through him', () => {
  for (const x of [-1.2, -.6, -.5, -.3, 0]) { const l = LEVELS.beginner, f = makeFielder(plain, l.field, () => .5), d = makeDelivery(plain, bowl(() => .5, {level: l, type: 'good'}), {level: l}); d.swing({defend: true}); d.time = 2; d.hit = {}; d.hitAt = 2; d.ball = newBall([x, .036, .4], [0, 0, -.3]); d.ball.rolling = true; f.start(d);
    for (let i = 0; i < 2400 && f.mode !== 'got'; i++) { d.time += STEP; f.step(d, STEP); const [hip] = bodyAt(d.plan, d.moment()); assert.ok(Math.hypot(f.p[0] - hip[0], f.p[1] - hip[2]) > .69, 'inside the batter'); }
    assert.equal(f.mode, 'got', `never reached a ball at ${x}`); }
});
test('levels change timing and accuracy, not only speed', () => { const good = level => many(60, () => ball(.05, {}, {level})).filter(d => d.result.runs === 6).length; assert.ok(good('beginner') > good('expert')); const spread = level => { const x = many(200, () => forecast(bowl(random, {level: LEVELS[level], type: 'good'}).ball, 0).at[0]), m = x.reduce((a, b) => a + b) / 200; return x.reduce((a, b) => a + (b - m) ** 2, 0); }; assert.ok(spread('beginner') > spread('expert') * 1.3); });
test('timing words', () => { const hit = {middle: .9}; assert.equal(judgeTiming(0, hit, TIMING), 'PERFECT!'); assert.equal(judgeTiming(.03, hit, TIMING), 'GOOD TIMING'); assert.equal(judgeTiming(.06, hit, TIMING), 'EARLY'); assert.equal(judgeTiming(-.06, hit, TIMING), 'LATE'); assert.equal(judgeTiming(.2, hit, TIMING), 'MISTIMED'); assert.equal(judgeTiming(0, {...hit, edged: true}, TIMING), 'EDGED'); });

const four = {kind: 'runs', runs: 4}, six = {kind: 'runs', runs: 6}, one = {kind: 'runs', runs: 1}, dot = {kind: 'dot', runs: 0, why: 'Missed'}, out = {kind: 'out', runs: 0, why: 'Bowled'}, wide = {kind: 'wide', runs: 1};
test('Six Challenge: a dot is out, a six gives six fresh balls, six balls without one ends it', () => {
  assert.match(tally(newInnings(), dot).over.why, /dot ball/); let s = newInnings(); for (let i = 0; i < 5; i++) s = tally(s, four); assert.equal(s.left, 1); assert.ok(!s.over); s = tally(s, six); assert.deepEqual([s.left, s.score, s.sixes], [6, 26, 1]); for (let i = 0; i < 6; i++) { assert.ok(!s.over); s = tally(s, one); } assert.match(s.over.why, /without a six/);
});
test('Run Chase: overs, strike, wides, wickets and how it ends', () => {
  const start = () => ({...newInnings('match', 'beginner', {overs: 2, random}), target: 20}); let s = tally(start(), one); assert.equal(s.striker, 1); s = tally(s, wide); assert.deepEqual([s.balls, s.score, s.extras, s.striker], [1, 2, 1, 1]); s = tally(s, dot); assert.ok(!s.over);
  for (let i = 0; i < 4; i++) s = tally(s, dot); assert.equal(overs(s.balls), '1.0'); assert.equal(s.striker, 0); assert.deepEqual(needed(s), {runs: 18, balls: 6}); let w = start(); for (let i = 0; i < 3; i++) w = tally(w, out); assert.equal(w.wickets, 3); assert.equal(w.over.won, false); assert.equal(w.batters.length, 4);
  let v = start(); for (let i = 0; i < 4; i++) v = tally(v, six); assert.equal(v.over.won, true); let t = {...start(), target: 13}; for (let i = 0; i < 12; i++) t = tally(t, one); assert.equal(t.over.won, null); assert.equal(t.batters.reduce((a, b) => a + b.runs, 0) + t.extras, t.score);
});
test('Practice never ends', () => { let s = newInnings('practice'); for (let i = 0; i < 40; i++) s = tally(s, i % 2 ? out : dot); assert.ok(!s.over); assert.equal(s.balls, 40); });
test('saves: broken, old and odd data come back valid', () => {
  for (const bad of [null, '', '{', '[]', '5', '{"career":{"runs":-4,"sixes":"x"},"history":[null,{"score":"a"}],"earned":["nope"],"kit":"night","settings":{"level":"god","music":9,"extra":1,"shake":"yes"}}']) { const s = repair(bad, '31'); assert.equal(s.career.runs, 0); assert.equal(s.kit, 'campus'); assert.equal(s.settings.level, SETTINGS.level); assert.equal(s.settings.shake, true); assert.ok(s.settings.music <= 1 && !('extra' in s.settings)); }
  assert.equal(repair(null, '31').career.highest, 31); let s = empty(), i = newInnings(); for (const r of [six, six, six, dot]) i = tally(i, r); const r = record(s, i, 5); assert.deepEqual(r.earned.map(a => a.id), ['first-six', 'three-sixes']); assert.deepEqual(repair(JSON.stringify(r.save)), r.save); assert.equal(record(s, tally(newInnings('practice'), six)).save, s); assert.equal(board(r.save.history, 'sixes')[0].value, 3); assert.equal(new Set(ACHIEVEMENTS.map(a => a.id)).size, ACHIEVEMENTS.length);
});
test('the packed court is complete, and no two packed files share a name on Android', () => {
  const at = f => new URL('../' + f, import.meta.url), c = JSON.parse(readFileSync(at('assets/court/court.json'))), bin = readFileSync(at('assets/court/court.bin')); assert.equal(bin.length, c.points * c.stride + c.indices * 4); assert.ok(c.indices / 3 < 80000, 'light enough for a phone'); const world = makeWorld(c); const real = many(30, () => ball(0, {}, {world})).map(d => d.result.runs + (d.result.how || '')); assert.ok(real.filter(r => r === '6').length > 27, real.join()); assert.ok(Math.abs(2 * COURT.side - 80 * .16) < .01 && Math.abs(COURT.front - (525 - 384) * .16) < .01); assert.equal(Object.keys(MODES).length, 3);
  const names = [...(readFileSync(at('src/files.js'), 'utf8') + readFileSync(at('src/sound.js'), 'utf8')).matchAll(/require\('\.\.\/(assets\/[^']+)\.(?!json)\w+'\)/g)].map(m => m[1]); assert.ok(names.length > 20); assert.equal(new Set(names).size, names.length);
});
