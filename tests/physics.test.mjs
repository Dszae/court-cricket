import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newBall, bowl, makeDelivery, forecast, batAt, planShot, bodyAt, legBefore, size, RELEASE, STEP} from '../src/physics.js';
import {Batter, Bowler} from '../src/people.js';
import {BALL, COURT, DELIVERIES, LEVELS, PADS, SWING} from '../src/config.js';
import {coast, walk} from '../src/fielder.js';
import {ball, deg, file as fileAt, json, many, plain, random, real, reseed} from './help.mjs';

test('a well timed straight loft is six, and a ground shot never is', () => { assert.ok(many(30, () => ball(0)).filter(d => d.result.runs === 6).length >= 28); assert.ok(many(30, () => ball(0, {loft: false, aim: 9 * deg})).every(d => d.result.runs !== 6)); });
test('a hit onto either backboard is six, the post under it is not', () => {
  const hit = (p, v, bounced = false) => { const d = makeDelivery(real, bowl(() => .5)); Object.assign(d, {hit: {edged: false}, hitAt: 0, landed: bounced}); Object.assign(d.ball, {p, v, spin: [0, 0, 0], swing: 0}); for (let i = 0; !d.result && i < 5000; i++) d.step(STEP); return d; };
  for (const d of [hit([0, 3.4, -20], [0, 0, -15]), hit([0, 3.4, -20], [0, 0, -15], true), hit([0, 3.4, .5], [0, 1, 10])]) { assert.ok(d.glass); assert.deepEqual([d.result.kind, d.result.runs, d.result.why], ['runs', 6, 'Off the backboard']); }
  const post = hit([0, 1.5, 2.5], [0, 0, 12]); assert.ok(post.touched && !post.glass && post.result.runs !== 6);
});
test('ground shots into the gap beat the bowler, and straight at him do not', () => { assert.ok(many(40, () => ball(0, {loft: false, aim: 10 * deg})).filter(d => d.result.runs === 4).length > 24); assert.ok(many(30, () => ball(0, {loft: false})).every(d => d.result.how === 'fielded')); });
test('the frame rate does not change what happens', () => { for (let i = 0; i < 12; i++) { const s = reseed(), late = (i - 6) * .012, run = frame => { reseed(s); const d = ball(late, {aim: i * .05}, {frame}); return [d.result.kind, d.result.runs, d.hit?.speed || 0]; }, a = run(1 / 30); for (const f of [1 / 60, 1 / 144]) { const b = run(f); assert.deepEqual(b.slice(0, 2), a.slice(0, 2)); assert.ok(Math.abs(a[2] - b[2]) < .4, `${a[2]} ${b[2]}`); } } });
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
// A ball already over the boundary, played on until it stops.
const after = (p, v) => { const b = newBall(p, v), met = []; for (let i = 0; i < 9 / STEP; i++) { const e = real.advance(b); if (e?.what) met.push(e.what); } return {p: b.p, met}; };
test('a six into the tall building comes back to the court, and one that misses it drops behind the campus wall', () => {
  for (const y of [3, 6, 10, 14]) for (const x of [-5, 2, 6]) { const {p, met} = after([x, y, -24], [x * .05, 2, -15]); assert.ok(met.includes('tower')); assert.ok(p[2] > -COURT.front && Math.abs(p[0]) < COURT.net, `hit at ${y} m, ended at ${p}`); }
  for (const x of [-7.6, 12]) { const {p, met} = after([x, 6, -24], [0, 4, -15]); assert.ok(!met.includes('tower')); assert.ok(p[2] < -27.2 && p[1] > -.5 && p[1] < 1, `ended at ${p}`); }
});
test('nothing goes through the front wall, and a ball can lie on a roof', () => {
  for (const x of [-8, 3, 8]) { const {p, met} = after([x, .8, -23], [0, 1, -22]); assert.ok(met.includes('wall') && p[2] > -27.3, `through the wall at ${p}`); }
  const {p} = after([19, 14, -10], [0, 0, 0]); assert.ok(p[1] > 10, `fell through H Block to ${p}`);
});
test('a four along the ground ends at the pads, from net to net', () => {
  for (const x of [-8, -3, 4, 8]) { const {p, met} = after([x, .036, -20.9], [0, 0, -9]); assert.ok(met.includes('pad') && p[2] > -PADS.z - .01, `ended at ${p}`); }
});
test('a fielder held up by a net stops running', () => {
  const f = {p: [-8, -10], v: 5, face: -Math.PI / 2}; for (let i = 0; i < 240; i++) walk(f, [-12, -10], [-12, -10], [9, 9], 5, STEP); assert.ok(f.p[0] >= -8.5 && f.v < .2, `still doing ${f.v} m/s`);
});
test('the batter holds the bat in both hands, thumbs towards the blade, without breaking his wrists', () => {
  const file = readFileSync(fileAt('assets/players/batter.bin')), man = new Batter(json('assets/players/batter.json'), file.buffer.slice(file.byteOffset, file.byteOffset + file.length), [null, null, {}]), way = (a, b) => { const p = man.rig.at(a), q = man.rig.at(b), d = [0, 1, 2].map(i => q[i] - p[i]), l = Math.hypot(...d); return d.map(v => v / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const shot of [null, {loft: true}, {loft: false}, {aim: 1.1}, {aim: -1.1}, {defend: true}]) for (const s of [-.1, 0, .15, .3]) {
    const d = makeDelivery(plain, bowl(() => .5, {type: 'good'}), {}); man.lift = shot ? 1 : 0; if (shot) { d.time = d.ideal.t - SWING.lead; d.swing(shot); d.time = d.swungAt + d.plan.lead + s; } man.update(1, 0, {ready: !!shot, delivery: d, watch: [0, 1, -5]});
    const q = man.bat.quaternion, down = [2 * (q.x * q.y - q.w * q.z), 1 - 2 * (q.x * q.x + q.z * q.z), 2 * (q.y * q.z + q.w * q.x)].map(v => -v);
    for (const side of ['Left', 'Right']) { const bend = Math.acos(dot(way(side + 'ForeArm', side + 'Hand'), way(side + 'Hand', side + 'HandMiddle1'))) * 57.3; assert.ok(bend < 70, `${JSON.stringify(shot)} ${side} wrist bends ${bend.toFixed(0)} at ${s}`); if (!shot) assert.ok(dot(way(side + 'HandPinky1', side + 'HandIndex1'), down) > .3, `${side} hand is upside down`); }
  }
});
test('the body the ball hits is the body on the screen', () => {
  const file = readFileSync(fileAt('assets/players/batter.bin')), man = new Batter(json('assets/players/batter.json'), file.buffer.slice(file.byteOffset, file.byteOffset + file.length), [null, null, {}]); man.lift = 1;
  for (const shot of [null, {}, {loft: false}, {aim: 1.1}, {aim: -1.1}, {defend: true}]) {
    const d = makeDelivery(plain, bowl(() => .5, {type: 'good'}), {}); d.time = d.ideal.t - SWING.lead; if (shot) { d.swing(shot); d.time = d.swungAt + d.plan.lead; } man.update(1, 0, {ready: true, delivery: d, watch: [0, 1, -5]});
    const body = bodyAt(d.plan, d.moment()); for (const [i, name] of [[0, 'Hips'], [1, 'Neck'], [3, 'LeftLeg'], [5, 'RightLeg']]) { const gap = Math.hypot(...man.rig.at(name).slice(0, 3).map((v, k) => v - body[i][k])); assert.ok(gap < .16, `${JSON.stringify(shot)} ${name} is ${gap.toFixed(2)} m off`); }
  }
});
const person = (Kind, name) => { const b = readFileSync(fileAt(`assets/players/${name}.bin`)); return new Kind(json(`assets/players/${name}.json`), b.buffer.slice(b.byteOffset, b.byteOffset + b.length), [null, null, {}]); }, spot = (man, bone) => man.rig.at(bone).slice(0, 3);
const facing = (man, a, b) => { const p = spot(man, a), q = spot(man, b); return Math.atan2(q[2] - p[2], p[0] - q[0]); };       // which way the line from his left to his right side points
test('the bowler lands on his back foot, then his front one, and lets go on the ground with his hand at the release point', () => {
  for (const body of ['bowler']) {       // the only one of the three bodies that bowls
    const man = person(Bowler, body), dt = 1 / 120, seen = []; for (let i = 0, t = -1.75; t < 1.05; t += dt, i++) { man.update(i * dt, dt, t, {watch: [0, 1, 0]}); seen.push({t, hips: spot(man, 'Hips'), hand: man.hand().slice(0, 3), left: spot(man, 'LeftFoot')[1] - man.rig.ankle, right: spot(man, 'RightFoot')[1] - man.rig.ankle, low: facing(man, 'LeftUpLeg', 'RightUpLeg'), high: facing(man, 'LeftArm', 'RightArm')}); }
    const at = t => seen.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a), go = at(0); assert.ok(size(go.hand.map((v, i) => v - RELEASE[i])) < .09, `${body}'s hand is ${size(go.hand.map((v, i) => v - RELEASE[i])).toFixed(2)} m off`);
    assert.ok(at(-.2).right < .05 && at(-.2).left > .2, 'back foot first'); for (const t of [-.06, 0, .08]) assert.ok(at(t).left < .07, `${body}'s front foot is ${at(t).left.toFixed(2)} m up at ${t}`);
    assert.ok(at(-.06).low - at(-.06).high > .3, 'the hips open before the chest');
    for (let i = 1; i < seen.length; i++) { const v = Math.hypot(seen[i].hips[0] - seen[i - 1].hips[0], seen[i].hips[2] - seen[i - 1].hips[2]) / dt; if (seen[i].t > -1 && seen[i].t < .3) assert.ok(v > 2 && v < 7, `${body}'s body does ${v.toFixed(1)} m/s at ${seen[i].t.toFixed(2)}`); }
  }
});
test('in a stroke both feet stay on the ground, and the hips turn before the chest', () => {
  for (const shot of [{loft: false}, {loft: true}, {aim: 1.1}, {aim: -1.1}, {defend: true}]) {
    const man = person(Batter, 'batter'), d = makeDelivery(plain, bowl(() => .5, {type: 'good'}), {}); man.lift = 1; d.time = d.ideal.t - SWING.lead; d.swing(shot); const turned = s => { d.time = d.swungAt + d.plan.lead + s; man.update(1, 0, {ready: true, delivery: d, watch: [0, 1, -5]}); return [facing(man, 'LeftUpLeg', 'RightUpLeg'), facing(man, 'LeftArm', 'RightArm')]; };
    for (const s of [0, .1, .2, .3]) { turned(s); for (const side of ['Left', 'Right']) { const up = spot(man, side + 'Foot')[1] - man.rig.ankle; assert.ok(up < .13 && up > -.02, `${JSON.stringify(shot)} ${side} foot is ${up.toFixed(2)} m up at ${s}`); assert.ok(spot(man, side + 'ToeBase')[1] < .1, `${JSON.stringify(shot)} ${side} toes hang at ${s}`); } }
    if (!shot.aim && !shot.defend) { const [h0, c0] = turned(-.16), [h1, c1] = turned(-.08), [h2, c2] = turned(.34); assert.ok((h1 - h0) / (h2 - h0) > (c1 - c0) / (c2 - c0), 'hips first'); }
  }
});
test('a fielder who stops or picks the ball up keeps his momentum', () => {
  const f = {p: [0, -10], v: 0, face: 0}; for (let i = 0; i < 240; i++) walk(f, [0, 0], [0, 0], [9, 9], 5, STEP); const v = f.v, was = f.p[1]; coast(f, [9, 9], STEP); assert.ok(f.p[1] - was > v * STEP * .9); for (let i = 0; i < 240; i++) coast(f, [9, 9], STEP); assert.ok(f.v === 0 && f.p[1] - was > .5 && f.p[1] - was < 2);
});
test('a running fielder does not skate: a foot that is down stays down', () => {
  const read = f => { const b = readFileSync(fileAt(f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, man = new Bowler(json('assets/players/bowler.json'), read('assets/players/bowler.bin'), [null, null, {}]), dt = 1 / 60, f = {p: [0, -10], v: 5, face: 0, mode: 'watch', gap: 9}; let worst = 0, held = 0, was = null;
  for (let i = 0; i < 180; i++) {
    f.p = [0, f.p[1] + f.v * dt]; man.field(i * dt, dt, [0, 1, 20], f, null); const now = ['Left', 'Right'].map(s => ({at: man.rig.at(s + 'Foot').slice(), on: man.rig.treads[s].on}));
    if (was && i > 30) for (const k of [0, 1]) if (was[k].on && now[k].on) { const slid = Math.hypot(now[k].at[0] - was[k].at[0], now[k].at[2] - was[k].at[2]); held++; worst = Math.max(worst, slid); }
    was = now;
  }
  assert.ok(held > 20, `only ${held} planted frames`); assert.ok(worst < .02, `a planted foot slid ${worst} m in a frame`);
});
test('levels change timing and accuracy, not only speed', () => { const good = level => many(60, () => ball(.05, {}, {level})).filter(d => d.result.runs === 6).length; assert.ok(good('beginner') > good('expert')); const spread = level => { const x = many(200, () => forecast(bowl(random, {level: LEVELS[level], type: 'good'}).ball, 0).at[0]), m = x.reduce((a, b) => a + b) / 200; return x.reduce((a, b) => a + (b - m) ** 2, 0); }; assert.ok(spread('beginner') > spread('expert') * 1.3); });
test('spin and seam change the ball, not just its name', () => {
  const l = {...LEVELS.intermediate, scatter: 0}, after = type => { const b = bowl(() => .5, {level: l, type, spot: {x: 0, length: 4}}).ball; let was; while (!b.bounces) { was = b.v; plain.advance(b); } return {kept: b.v[2] / was[2], x: b.v[0] - was[0]}; };
  const top = after('topspin'), slide = after('slider'); assert.ok(top.kept > slide.kept + .05, `${top.kept} ${slide.kept}`); assert.ok(after('googly').x < -.3 && after('legbreak').x > .3); assert.ok(after('legcutter').x > .1 && after('cutter').x < -.1);
  const kick = r => { const b = bowl(() => r, {level: l, type: 'good'}).ball; let v = 0; while (!b.bounces) { v = b.v[0]; plain.advance(b); } return b.v[0] - v; }; assert.ok(kick(.95) - kick(.05) > .5);
});
test('a bowler can aim at a spot, and a wilder ball misses it by more', () => {
  const at = (spot, wild) => { const b = bowl(random, {level: LEVELS.expert, type: 'medium', spot, wild}).ball; while (!b.bounces) plain.advance(b); return b.p; };
  for (const spot of [{x: .3, length: 4}, {x: -.4, length: 6}, {x: 0, length: 2}]) { const p = at(spot, 0); assert.ok(Math.abs(p[0] - spot.x) < .06 && Math.abs(p[2] + spot.length) < .3, `${p} for ${spot.x} ${spot.length}`); }
  const miss = wild => many(80, () => Math.abs(at({x: 0, length: 5}, wild)[2] + 5)).reduce((a, b) => a + b) / 80; assert.ok(miss(3) > miss(1) * 1.8);
});
test('the hoop is iron: a ball meets its ring and drops through its middle', () => {
  const drop = x => { const b = newBall([x, 4.2, 1.44], [0, -9, 0]); for (let i = 0; i < 120; i++) { const e = real.advance(b); if (e?.what === 'rim') return 'rim'; if (b.p[1] < 2.5) return 'through'; } }; assert.equal(drop(.229), 'rim'); assert.equal(drop(0), 'through'); assert.equal(drop(.5), 'through');
  for (const v of [12, 30, 45]) { const b = newBall([0, 3.005, -.2], [0, .3, v]); let e = null; for (let i = 0; i < 80 && !e; i++) e = real.advance(b); assert.equal(e?.what, 'rim', `went through the iron at ${v} m/s`); }
});
test('leg before follows Law 36', () => {
  const at = (x, vx = 0) => newBall([x, .3, -1.3], [vx, 0, 20]); assert.ok(legBefore(at(0), 0, true)); assert.ok(!legBefore(at(0), -.3, true), 'pitched outside leg'); assert.ok(!legBefore(at(.3, -4), .3, true), 'hit outside off, playing a shot'); assert.ok(legBefore(at(.3, -4), .3, false), 'no shot offered'); assert.ok(!legBefore(at(0, 6), 0, true), 'going past off stump'); assert.ok(!legBefore(newBall([0, .8, -1.3], [0, 1, 20]), 0, true), 'going over');
});
test('stepping out meets the ball further down the pitch, and a body goes with it', () => {
  const t = bowl(() => .5, {type: 'offbreak'}).ball, near = planShot(t, {}), far = planShot(t, {charge: true}); near.lead = far.lead = SWING.lead; assert.ok(near.at[2] - far.at[2] > 1.1 && far.t < near.t); assert.ok(bodyAt(far, 0, 1.2)[0][2] < bodyAt(near, 0)[0][2] - 1);
  assert.equal(planShot(t, {aim: 1.3, loft: false}).name === 'Reverse sweep', forecast(t, -1.4).at[1] < .5);
});
