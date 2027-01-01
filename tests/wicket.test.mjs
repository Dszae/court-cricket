// Stumps, bails and what the ball does to them.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BALL, COURT, STUMPS, UMPIRE} from '../src/config.js';
import {knock, makeWorld, newBall, size} from '../src/physics.js';
import {Timber, GLOVE, blow} from '../src/wicket.js';

const energy = o => .5 * o.kind.mass * size(o.v) ** 2 + .5 * o.kind.across * size(o.w) ** 2 + o.kind.mass * 9.81 * o.p[1];
const low = o => o.p[1] - Math.abs(o.u[1]) * o.kind.half - o.kind.radius;
const fall = (t, seconds = 8) => { for (let i = 0; i < seconds * 60; i++) { t.update(1 / 60); for (const o of t.parts) assert.ok(low(o) > -.03 && o.p.every(Number.isFinite), `under the ground at ${low(o)}`); } };

test('the ball gives the stumps what it loses, and only to the ones it touches', () => {
  for (const x of [0, .02, .048, -.1, .14]) {
    const b = newBall([x, .4, 0], [1, -1, 26]), was = [...b.v], hits = knock(b, 0); assert.ok(hits.length, `missed at ${x}`);
    for (let a = 0; a < 3; a++) assert.ok(Math.abs(hits.reduce((s, h) => s + h.push[a], 0) + BALL.mass * (b.v[a] - was[a])) < 1e-9);
    assert.ok(size(b.v) < size(was)); for (const h of hits) assert.ok(Math.abs(x - (h.i - 1) * STUMPS.gap) < BALL.radius + STUMPS.radius);
  }
  assert.equal(knock(newBall([0, .73, 0], [0, 0, 20]), 0).length, 0, 'over the top it only takes the bails');
});
test('a fast ball sends a stump flying and it comes to rest lying down, without gaining energy', () => {
  const t = new Timber(), b = newBall([0, .5, 0], [0, 0, 28]); t.strike(0, knock(b, 0)); const middle = t.parts[1]; assert.ok(middle.free && !t.parts[0].free && !t.parts[2].free); assert.ok(t.parts[3].free && t.parts[4].free);
  const first = energy(middle); let was = first; for (let i = 0; i < 240; i++) { t.step(); const now = energy(middle); assert.ok(now < was + first * .02, `gained ${now - was}`); was = now; }
  fall(t); assert.ok(!t.moving, 'still moving'); assert.ok(Math.abs(middle.u[1]) < .1, 'not lying down'); assert.ok(middle.p[2] > .4 && middle.p[2] < 6, `flew ${middle.p[2]} m`);
});
test('an off stump hit leaves the leg side bail on, and a glove takes off both but no stumps', () => {
  const t = new Timber(); t.strike(0, [{i: 2, y: .5, push: [0, 0, 3]}]); assert.ok(t.parts[4].free && !t.parts[3].free); fall(t); assert.deepEqual(t.parts[3].p, t.parts[3].home);
  t.reset(); t.strike(1, blow(GLOVE, -1)); assert.deepEqual(t.parts.map(o => o.free), [...Array(8).fill(false), true, true]); fall(t); assert.ok(!t.moving);
});
test('the umpire stops a ball instead of letting it through', () => {
  const w = makeWorld({people: [UMPIRE]}), b = newBall([UMPIRE.x, 1, UMPIRE.z + 1], [0, 0, -25]); let hit; for (let i = 0; i < 40; i++) hit = w.advance(b) || hit; assert.equal(hit?.what, 'person'); assert.ok(b.p[2] > UMPIRE.z);
});
test('the far stumps are where the far stumps are drawn', () => { assert.equal(new Timber().parts[5].home[2], -COURT.pitch); });
