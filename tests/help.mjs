// Shared by the tests: a repeatable random source, courts, and one bowled ball.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeWorld, bowl, makeDelivery} from '../src/physics.js';
import {makeFielder} from '../src/fielder.js';
import {LEVELS, SWING, UMPIRE} from '../src/config.js';

export const deg = Math.PI / 180, file = f => new URL('../' + f, import.meta.url), json = f => JSON.parse(readFileSync(file(f))), real = makeWorld({...json('assets/court/court.json'), people: [UMPIRE]});
// A court like the real one: far backboard, side walls, and the fence behind the batter.
const board = {a: [-.88, -21.6], b: [.88, -21.6], bottom: 2.81, top: 3.91, bounce: .55, kind: 'board'}, wall = (x0, z0, x1, z1) => ({a: [x0, z0], b: [x1, z1], top: 8, bounce: .45, kind: 'wall'});
export const plain = makeWorld({walls: [board, wall(-10, 5, -10, -30), wall(10, 5, 10, -30), wall(-10, 5.3, 10, 5.3)]});
let seed = 5; export const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, reseed = s => { const was = seed; if (s) seed = s; return was; }, many = (n, f) => Array.from({length: n}, f);
// Bowls one ball at the lone bowler's field. late is the timing error in seconds; null means no shot.
export function ball(late, shot = {}, {level = 'intermediate', type, frame = 1 / 60, field = true, world = plain} = {}) {
  const l = LEVELS[level], d = makeDelivery(world, bowl(random, {level: l, type}), {level: l, rules: {wides: true}, field: field ? makeFielder(world, l.field, random) : null}); let results = 0;
  for (let i = 0; !d.result && i < 20 / frame; i++) { if (late !== null && d.swungAt === null && d.time >= d.ideal.t - SWING.lead + late) d.swing({loft: true, ...shot}, d.ideal.t - SWING.lead + late); results += d.step(frame).filter(e => e.kind === 'result').length; }
  assert.equal(results, 1, 'every ball gives exactly one result'); return d;
}
