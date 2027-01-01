import test from 'node:test';
import assert from 'node:assert/strict';
import {bodyAt, bowl, makeDelivery, newBall, STEP} from '../src/physics.js';
import {makeFielder} from '../src/fielder.js';
import {COURT, LEVELS, SWING} from '../src/config.js';
import {newSolo, tally} from '../src/scoring.js';
import {ball, deg, many, plain, random, real} from './help.mjs';

test('a hit over the Library or H Block is out, one towards them is not', () => {
  for (const [sign, name] of [[-1, 'Over the Library'], [1, 'Over H Block']]) {
    const all = many(500, (_, i) => ball((random() - .5) * .06, {aim: sign * (i % 2 ? .3 + random() * .5 : .5 + random() * .25), loft: i % 2 ? random() > .2 : true}, {world: real, level: 'expert'})), over = [[17, 17, -7], [15, 19, -9], [19, 18, -10]].map(([x, y, z]) => { const d = makeDelivery(real, bowl(() => .5)); Object.assign(d, {hit: {edged: false}, hitAt: 0}); Object.assign(d.ball, {p: [0, 1, -1.5], v: [sign * x, y, z], spin: [0, 0, 0], swing: 0}); for (let i = 0; !d.result && i < 5000; i++) d.step(STEP); return d; }), wide = all.filter(d => Math.abs(d.ball.p[0]) > COURT.side && !d.hit?.edged && d.result.how !== 'side');
    for (const d of over) { assert.equal(d.result.kind, 'out'); assert.equal(d.result.why, name); assert.ok(d.ball.p[1] > 7.5 && !d.landed && !d.touched); }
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
test('defending is not out in the Six Challenge', () => { const all = many(100, () => ball(0, {defend: true})), dots = all.filter(d => d.hit && d.result.kind === 'dot'); assert.ok(dots.length > 20); for (const d of dots) { const s = tally(newSolo(), d.result); assert.ok(!s.over && !s.wickets && s.left === 5); } });
test('an edge is out only when caught', () => {
  const all = many(800, () => ball((random() - .5) * .22, {aim: (random() - .5) * 2.4, loft: random() > .5})).filter(d => d.hit?.edged), wide = all.filter(d => Math.abs(d.ball.p[0]) > COURT.side), dots = all.filter(d => d.result.how === 'edged'); assert.ok(wide.length > 5 && dots.length > 5, `${wide.length} wide, ${dots.length} dots`); for (const d of all) if (d.result.how !== 'caught') { const s = tally(newSolo(), d.result); assert.ok(!s.over && !s.wickets, d.result.why); }
});
test('a ball lost beyond the fences ends soon', () => { const world = real, lost = many(600, () => ball((random() - .5) * .22, {aim: (random() - .5) * 2.4, loft: random() > .5}, {world})).filter(d => d.result.how === 'fielded' && !d.held && Math.abs(d.ball.p[0]) > 9.4); assert.ok(lost.length > 20, `${lost.length} lost`); for (const d of lost) assert.ok(d.result.runs && d.time - d.hitAt < 9, `${d.time - d.hitAt} s`); });
test('in the Six Challenge a hit ball is out only by a catch or over a roof', () => {
  const all = many(800, () => ball((random() - .5) * .16, {aim: (random() - .5) * 1.2, loft: random() > .7})).filter(d => d.hit); assert.ok(all.filter(d => d.result.kind === 'dot' && d.ball.bounces > 1).length > 10);
  for (const d of all) { const s = tally(newSolo(), d.result); if (s.wickets) assert.ok(d.result.how === 'side' || d.result.how === 'caught' && d.ball.bounces <= 1, `${d.result.why} after ${d.ball.bounces}`); }
});
test('the bowler never runs faster than his level allows', () => { const l = LEVELS.beginner, f = makeFielder(plain, l.field, random), d = makeDelivery(plain, bowl(random, {level: l}), {level: l, field: f}); while (!d.result) { if (d.time >= d.ideal.t - SWING.lead) d.swing({loft: false, aim: .5}); const was = [...f.p]; d.step(STEP); assert.ok(Math.hypot(f.p[0] - was[0], f.p[1] - was[1]) <= l.field.speed * STEP * 1.01); } });
test('the bowler goes round the batter, not through him', () => {
  for (const x of [-1.2, -.6, -.5, -.3, 0]) { const l = LEVELS.beginner, f = makeFielder(plain, l.field, () => .5), d = makeDelivery(plain, bowl(() => .5, {level: l, type: 'good'}), {level: l}); d.swing({defend: true}); d.time = 2; d.hit = {}; d.hitAt = 2; d.ball = newBall([x, .036, .4], [0, 0, -.3]); d.ball.rolling = true; f.start(d);
    for (let i = 0; i < 2400 && f.mode !== 'got'; i++) { d.time += STEP; f.step(d, STEP); const [hip] = bodyAt(d.plan, d.moment()); assert.ok(Math.hypot(f.p[0] - hip[0], f.p[1] - hip[2]) > .69, 'inside the batter'); }
    assert.equal(f.mode, 'got', `never reached a ball at ${x}`); }
});
