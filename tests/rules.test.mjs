import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeWorld, newBall, SIDE, ROPE, bowl, makeDelivery, newInnings, tally, LEAD} from '../src/physics.js';

const world = makeWorld(JSON.parse(readFileSync(new URL('../assets/court/court.json', import.meta.url))));
let seed = 5; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
// Bowls one ball. late is the timing error in seconds; null means no shot.
function ball(late, shot = {}) {
  const d = makeDelivery(world, bowl(world, random)), seen = [];
  while (!d.result && d.time < 20) { if (late !== null && d.swungAt === null && d.time >= d.cast.t - LEAD + late) d.swing({loft: true, ...shot}); seen.push(...d.step(1 / 60)); }
  assert.equal(seen.filter(e => e.kind === 'result').length, 1, 'every ball reports exactly one result');
  return d.result;
}
const many = (n, f) => Array.from({length: n}, f);

test('a well timed straight loft is six', () => assert.ok(many(40, () => ball(0)).every(r => r.runs === 6)));
test('a ground shot reaches the rope but is never six', () => assert.ok(many(40, () => ball(0, {loft: false})).every(r => r.runs === 4)));
test('over the Library or H Block side is out', () => {
  for (const [aim, name] of [[-.5, /Library/], [.5, /H Block/]]) for (const r of many(20, () => ball(0, {aim}))) { assert.equal(r.runs, 0); assert.match(tally(newInnings(), r).over, name); }
});
test('the boundary is the painted court, and its far backboard is solid', () => {
  assert.ok(Math.abs(2 * SIDE - 80 * .16) < .01 && Math.abs(ROPE - (525 - 384) * .16) < .01);
  const b = newBall([0, 3.4, -20], [0, 0, -20]); let hit = null; for (let i = 0; i < 60 && !hit; i++) hit = world.advance(b);
  assert.equal(hit?.kind, 'wall'); assert.ok(b.v[2] > 0);
});
test('leaving the ball is a dot, and a dot is out', () => assert.ok(many(20, () => ball(null)).every(r => !r.runs && tally(newInnings(), r).over)));
test('a six gives six fresh balls, and six balls without one ends it', () => {
  const four = {kind: 'runs', runs: 4, why: ''}, six = {kind: 'runs', runs: 6, why: ''}; let s = newInnings();
  for (let i = 0; i < 5; i++) s = tally(s, four); assert.equal(s.left, 1); assert.ok(!s.over);
  s = tally(s, six); assert.deepEqual([s.left, s.score, s.sixes], [6, 26, 1]); assert.ok(!s.over);
  for (let i = 0; i < 6; i++) { assert.ok(!s.over); s = tally(s, four); } assert.match(s.over, /without a six/);
});
test('no two packed files share a name on Android', () => {
  const names = [...readFileSync(new URL('../src/files.js', import.meta.url), 'utf8').matchAll(/require\('\.\.\/(assets\/[^']+)\.(?!json)\w+'\)/g)].map(m => m[1]);
  assert.ok(names.length > 8); assert.equal(new Set(names).size, names.length);
});
