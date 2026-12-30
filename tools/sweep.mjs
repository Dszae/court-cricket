// Bowls many balls at every timing error and prints what happens: node tools/sweep.mjs [level]
import {readFileSync} from 'node:fs';
import {makeWorld, bowl, makeDelivery} from '../src/physics.js';
import {makeFielder} from '../src/fielder.js';
import {LEVELS, SWING} from '../src/config.js';
const N = 30, world = makeWorld(JSON.parse(readFileSync(new URL('../assets/court/court.json', import.meta.url))));
let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const level = LEVELS[process.argv[2] || 'intermediate'], rules = {side: process.argv[3] || 'any', wides: true}, deg = Math.PI / 180;
export function play(late, shot, opt = {}) {
  const d = makeDelivery(world, bowl(random, {level, ...opt}), {level, rules, field: makeFielder(world, level.field, random)}); let at = null, n = 0;
  while (!d.result && n++ < 6000) { if (late !== null && d.swungAt === null) { at ??= 0; if (d.time >= d.ideal.t - SWING.lead + late + (shot.aim > .84 ? .02 : 0)) d.swing(shot); } d.step(1 / 240); }
  return d;
}
if (process.argv[1].endsWith('sweep.mjs')) for (const [label, shot] of [['lofted straight', {loft: true}], ['ground straight', {loft: false}], ['ground gap', {loft: false, aim: 9 * deg}], ['cover drive', {loft: false, aim: 15 * deg}], ['cut', {loft: false, aim: 60 * deg}], ['pull', {loft: false, aim: -62 * deg}], ['defend', {defend: true}]]) {
  console.log('\n' + label);
  for (let ms = -100; ms <= 100; ms += 20) {
    const n = {}; let v = 0, h = 0, a = 0, up = 0; for (let i = 0; i < N; i++) { const d = play(ms / 1000, shot), r = d.result || {kind: 'STUCK'}, k = r.kind === 'runs' ? String(r.runs) : r.how || r.kind; n[k] = (n[k] || 0) + 1; if (d.hit) { h++; v += d.hit.speed * 3.6; a += d.hit.angle / deg; up += d.hit.rise / deg; } }
    console.log(String(ms).padStart(5), `hit ${h}`.padEnd(7), `${(v / h).toFixed(0)}km/h ${(a / h).toFixed(0)}° up ${(up / h).toFixed(0)}°`.padEnd(24), JSON.stringify(n).replace(/["{}]/g, ''));
  }
}
