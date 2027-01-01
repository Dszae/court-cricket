// Plays whole matches between two computer sides and prints what a typical one looks like: node tools/simulate.mjs [level] [matches] [balanced|attack|defend]
import {readFileSync} from 'node:fs';
import {makeWorld, bowl, makeDelivery} from '../src/physics.js';
import {makeTeam} from '../src/team.js';
import {LEVELS, UMPIRE} from '../src/config.js';
import {seeded, daring, chooseShot, chooseBowler, chooseBall} from '../src/brain.js';
import {CAMPUS, STANDARD, newMatch, current, replace, changeBowler, apply, advance} from '../src/rules.js';
export const court = makeWorld({...JSON.parse(readFileSync(new URL('../assets/court/court.json', import.meta.url))), people: [UMPIRE]});
export const side = name => ({name, players: ['fast', null, 'swing', 'off', 'leg'].map((style, i) => ({name: `${name} ${i + 1}`, style}))});
export function playBall(s, level, random, {setting, seen = [], world = court} = {}) {
  const style = s.bowlers[s.bowler].style, {mix, noball, wild} = chooseBall(style, level, random), thrown = bowl(random, {level, mix, wild}), men = [s.bowlers[s.bowler].name, s.bowlers[1].name, ...s.bowlers.filter((b, i) => i !== 1 && i !== s.bowler).map(b => b.name)];
  const team = makeTeam(world, {skill: level.field, random, setting, names: men, rules: s.rules}), d = makeDelivery(world, thrown, {rules: s.rules, level, field: team, noball, free: s.freeHit}), pick = chooseShot(thrown, {level, go: daring(s, level), men: team.men, seen, random}); if (pick?.charge) d.stepOut();
  for (let i = 0; !d.result && i < 6000; i++) { if (pick && d.swungAt === null && d.time >= pick.at) d.swing(pick.shot, pick.at); d.step(1 / 60); } if (!d.result) throw new Error('A ball never ended'); seen.push(thrown.pace); if (seen.length > 3) seen.shift(); return d;
}
export function playMatch(level, random, {overs = 5, setting, rules = CAMPUS, each = () => {}} = {}) { let m = newMatch([side('A'), side('B')], {rules, overs}), seen = []; while (!m.result) { let s = current(m); if (s.over) { m = advance(m); continue; } if (s.bowler === null) s = changeBowler(s, chooseBowler(s, random)); const d = playBall(s, level, random, {setting, seen}); s = apply(s, d.result); each(d, s); m = replace(m, s); } return m; }
if (process.argv[1].endsWith('simulate.mjs')) {
  const level = LEVELS[process.argv[2] || 'intermediate'], n = Number(process.argv[3] || 8), tally = {}, how = {}, from = {}; let runs = 0, balls = 0, wickets = 0, sum = 0, count = 0, longest = 0; const t0 = Date.now();
  for (let i = 0; i < n; i++) playMatch(level, seeded(i * 7919 + 3), {setting: process.argv[4], rules: process.argv[5] === 'standard' ? STANDARD : CAMPUS, each: d => { const r = d.result, k = r.kind === 'out' ? 'W' : r.wide ? 'wide' : String(r.runs); tally[k] = (tally[k] || 0) + 1; if (r.out) how[r.why] = (how[r.why] || 0) + 1; from[r.from] = (from[r.from] || 0) + 1; balls++; runs += r.runs; wickets += r.kind === 'out'; const took = d.time - (d.live ?? d.time); sum += took; longest = Math.max(longest, took); count++; }});
  console.log(`${n} matches, ${balls} balls, ${(runs / balls * 6).toFixed(1)} an over, a wicket every ${(balls / wickets).toFixed(1)} balls, live ${(sum / count).toFixed(1)} s, longest ${longest.toFixed(1)} s, ${((Date.now() - t0) / balls).toFixed(1)} ms a ball`); console.log(tally, how, from);
}
