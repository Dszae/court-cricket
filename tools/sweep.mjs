// How shots turn out for many timings and directions. Used to tune the bat, not part of the app.
import {readFileSync} from 'node:fs';
import {makeWorld, bowl, makeDelivery, LEAD} from '../src/physics.js';
const world = makeWorld(JSON.parse(readFileSync(new URL('../assets/court/court.json', import.meta.url))));
let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
export function play(thrown, late, shot) { const d = makeDelivery(world, thrown), t = d.cast.t - LEAD + late; while (!d.result) { if (d.swungAt === null && d.time >= t) d.swing(shot); d.step(1 / 240); } return d; }
if (process.argv[1].endsWith('sweep.mjs')) for (const loft of [true, false]) {
  console.log(loft ? 'LOFTED' : 'GROUND', 'late(ms)  6 4 2 1 dot side miss/bowled | mean angle, middle');
  for (let ms = -140; ms <= 140; ms += 20) {
    const n = {6: 0, 4: 0, 2: 0, 1: 0, dot: 0, side: 0, miss: 0}; let mid = 0, hits = 0, ang = 0;
    for (let i = 0; i < 120; i++) { const d = play(bowl(world, random), ms / 1000, {loft}), r = d.result; n[r.runs || (/Out over|behind/.test(r.why) ? 'side' : d.hit ? 'dot' : 'miss')]++; if (d.hit) { hits++; mid += d.hit.middle; ang += Math.atan2(d.ball.p[0], -d.ball.p[2]) * 57.3; } }
    console.log(String(ms).padStart(5), Object.entries(n).sort((a, b) => 0).map(([k, v]) => k + ':' + String(v).padStart(3)).join(' '), (ang / hits).toFixed(1), (mid / hits).toFixed(2));
  }
}
