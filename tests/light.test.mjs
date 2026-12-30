// Daylight, and what the commentator says.
import test from 'node:test';
import assert from 'node:assert/strict';
import {TIMES, later, lightAt, sunAt} from '../src/light.js';
import {closing, lineFor} from '../src/commentary.js';

test('the sun rises in the east, is highest at noon and sets in the west', () => {
  const [morning, noon, evening] = [8, 12.15, 17].map(sunAt); assert.ok(morning[0] > 0 && evening[0] < 0); assert.ok(noon[1] > morning[1] && noon[1] > evening[1]); assert.ok(Math.abs(Math.hypot(...noon) - 1) < 1e-9); assert.ok(noon[2] > 0, 'in Kathmandu it stands to the south');
});
test('light changes smoothly all day, and shadows never get endless', () => {
  let was = lightAt(6); for (let h = 6.05; h < 18.6; h += .05) { const l = lightAt(h); assert.ok([...l.sunColor, ...l.sky, ...l.horizon, l.exposure].every(v => Number.isFinite(v) && v >= 0)); assert.ok(l.shadow[1] > .12); l.sunColor.forEach((v, i) => assert.ok(Math.abs(v - was.sunColor[i]) < .2, `jump at ${h}`)); was = l; }
  const golden = lightAt(TIMES.golden[1]).sunColor, noon = lightAt(TIMES.noon[1]).sunColor; assert.ok(golden[2] / golden[0] < noon[2] / noon[0], 'golden hour is warmer'); assert.ok(later(15, 1000) <= 18.3);
});
test('the commentator names the right event and leaves no gaps in a line', () => {
  const say = d => lineFor({runs: 0, error: null, batter: 'Asha', bowler: 'Binod', ...d}, () => 0);
  assert.match(say({six: true, runs: 6, hit: {distance: 41.4}}), /six! 41 metres/); assert.match(say({lost: true, how: 'runout'}), /Run out/); assert.match(say({lost: true, how: 'caught', why: 'One drop, one hand'}), /One drop/); assert.match(say({extra: 'noball', runs: 1}), /No ball/); assert.equal(say({runs: 1, hit: {}}), null);
  for (const how of ['bowled', 'caught', 'lbw', 'stumped', 'hitwicket', 'side']) for (const r of [0, .99]) assert.doesNotMatch(lineFor({lost: true, how, batter: 'Asha', bowler: 'Binod'}, () => r), /[{}]|undefined/);
  assert.match(closing({result: {winner: null}}), /tied/); assert.match(closing({result: {winner: 0, why: 'Civil won by 3 runs'}}), /^Civil won/);
});
