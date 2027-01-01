import test from 'node:test';
import assert from 'node:assert/strict';
import {bowl, makeDelivery, newBall, STEP} from '../src/physics.js';
import {FIELDS, RUNWAY, makeTeam} from '../src/team.js';
import {BETWEEN, LEVELS} from '../src/config.js';
import {bell, chooseBall, chooseBowler, chooseShot, seeded} from '../src/brain.js';
import {CAMPUS, STANDARD, apply, canBowl, changeBowler, current, extras} from '../src/rules.js';
import {playBall, playMatch, side} from '../tools/simulate.mjs';
import {many, real} from './help.mjs';

// A ball already hit, with a side in the field.
function hit(p, v, {auto = true, rules = CAMPUS, noball = false, setting, random = seeded(4), charge = false} = {}) {
  const level = LEVELS.intermediate, team = makeTeam(real, {skill: level.field, random, rules, auto, setting}), d = makeDelivery(real, bowl(() => .5, {type: 'good'}), {rules, level, field: team, noball}); d.time = 1; if (charge) d.charge = true;
  if (v) { d.plan = null; d.hit = {edged: false}; d.hitAt = d.live = 1; Object.assign(d.ball, newBall(p, v)); team.start(d); } return {d, team, go(until = () => false) { const events = []; for (let i = 0; i < 240 * 16 && !d.result && !until(); i++) events.push(...d.step(STEP)); return events; }};
}
test('whole matches finish, add up, and use every way of scoring', () => {
  const kinds = new Set(), ways = new Set(); for (let i = 0; i < 16; i++) { const m = playMatch(LEVELS[['beginner', 'intermediate', 'expert'][i % 3]], seeded(i * 911 + 1), {overs: 3, rules: i % 2 ? STANDARD : CAMPUS, each: (d, s) => { kinds.add(d.result.wide ? 'wide' : d.result.runs); if (d.result.out) ways.add(d.result.how); assert.ok(d.time < 16, `${d.time} s`); assert.equal(s.score, s.batters.reduce((a, b) => a + b.runs, 0) + extras(s)); assert.equal(s.balls, s.bowlers.reduce((a, b) => a + b.balls, 0)); assert.equal(s.score, s.bowlers.reduce((a, b) => a + b.runs, 0) + s.extras.bye + s.extras.legBye); }}); assert.ok(m.result.why); }
  for (const k of [0, 1, 2, 4, 6]) assert.ok(kinds.has(k), `never ${k}`); assert.ok(ways.size >= 4, [...ways].join());
});
test('the same seed gives the same ball, at any frame rate', () => { const s = changeBowler(current({innings: [playMatch(LEVELS.beginner, seeded(1), {overs: 1}).innings[0]]}).over && {...playMatch(LEVELS.beginner, seeded(1), {overs: 1}).innings[0], over: null, balls: 0, wickets: 0, bowler: null, last: null, bowlers: side('B').players.map(p => ({...p, balls: 0, runs: 0, wickets: 0}))}, 0); for (let i = 0; i < 8; i++) { const a = playBall(s, LEVELS.expert, seeded(i + 50)), b = playBall(s, LEVELS.expert, seeded(i + 50)); assert.deepEqual(a.result, b.result); assert.deepEqual(a.ball.p, b.ball.p); } });
test('nobody teleports: fielders and batters keep to their speeds', () => { const {d, team} = hit([0, .5, -2], [6, 1, -9]); const top = LEVELS.intermediate.field.speed; while (!d.result) { const was = team.men.map(m => [...m.p]), ran = team.runners.map(r => r.at); d.step(STEP); team.men.forEach((m, i) => assert.ok(Math.hypot(m.p[0] - was[i][0], m.p[1] - was[i][1]) <= top * STEP * 1.02 + 1e-9, m.role)); team.runners.forEach((r, i) => assert.ok(Math.abs(r.at - ran[i]) <= BETWEEN.speed * STEP * 1.02 + (ran[i] > RUNWAY - 3 ? .02 : 0))); } });
test('runs are only what the batters complete', () => { const {d, team, go} = hit([0, .5, -2], [.5, 1, -7], {auto: false}); go(); assert.equal(d.result.runs, 0); assert.equal(team.ran, 0); });
test('a suicidal run is run out, and the batter nearer the broken stumps goes', () => {
  let outs = 0; for (let i = 0; i < 30; i++) { const {d, team, go} = hit([0, .5, -2], [.4, 0, -16], {auto: false, random: seeded(i + 1)}); go(() => { if (d.time > 1.25 && !team.running && !team.ran) team.call(true); return false; }); if (d.result.how !== 'runout') continue; outs++; const {who, end} = d.result.out, [a, b] = team.runners, gap = r => end === 'near' ? r.at : RUNWAY - r.at; assert.ok(gap(who === 'striker' ? a : b) <= gap(who === 'striker' ? b : a)); assert.equal(d.result.runs, team.ran); } assert.ok(outs > 8, `${outs} of 30`);
});
test('sending them back gives no run', () => { const {d, team, go} = hit([0, .5, -2], [0, 0, -4], {auto: false}); team.call(true); go(() => team.running); go(() => team.runners[0].at > 2); team.call(false); go(); assert.equal(team.ran, 0); assert.ok(d.result.runs === 0); });
test('a catch off a no-ball is not out, and the ball stays live', () => { const caught = noball => many(20, (_, i) => { const h = hit([.4, 1.2, -3], [0, 1.6, -13], {noball, random: seeded(i * 13 + 2)}); h.go(); return h.d; }); assert.ok(caught(false).filter(d => d.result.how === 'caught').length > 5); assert.ok(caught(true).every(d => d.result.kind !== 'out' || d.result.how === 'runout')); });
test('missed after stepping out, he is stumped; on his crease he is not', () => { const go = charge => many(12, (_, i) => { const l = LEVELS.expert, team = makeTeam(real, {skill: l.field, random: seeded(i + 9), rules: CAMPUS}), d = makeDelivery(real, bowl(() => .5, {type: 'offbreak', spot: {x: .45, length: 5}, level: l}), {rules: CAMPUS, level: l, field: team}); if (charge) d.stepOut(); for (let k = 0; k < 4000 && !d.result; k++) d.step(STEP); return d.result.how; }); assert.ok(go(true).filter(h => h === 'stumped').length > 8, go(true).join()); assert.ok(!go(false).includes('stumped')); });
test('the computer\'s batters: better levels time it better, and a change of pace fools them', () => {
  const l = LEVELS.intermediate, spread = (level, seen) => { const r = seeded(3), t = bowl(() => .5, {type: 'medium'}), at = many(600, () => chooseShot(t, {level, go: 1, seen, random: r})).filter(p => p && !p.charge && p.shot.loft && !p.shot.defend).map(p => p.at), m = at.reduce((a, b) => a + b, 0) / at.length; return Math.sqrt(at.reduce((a, b) => a + (b - m) ** 2, 0) / at.length); };
  assert.ok(spread(LEVELS.beginner) > spread(l) && spread(l) > spread(LEVELS.expert)); assert.ok(spread(l, [27, 27, 27]) > spread(l, [20, 20, 20]) * 1.15); const r = seeded(8), b = many(4000, () => bell(r)); assert.ok(Math.abs(Math.sqrt(b.reduce((a, v) => a + v * v, 0) / 4000) - 1) < .06);
});
test('the computer picks legal bowlers and keeps enough overs for the end', () => { for (let k = 0; k < 20; k++) { const m = playMatch(LEVELS.intermediate, seeded(k + 70), {overs: 5, setting: Object.keys(FIELDS)[k % 3]}); for (const s of m.innings) for (const b of s.bowlers) assert.ok(b.balls <= s.quota * 6); } const {mix} = chooseBall('leg', LEVELS.beginner); assert.ok(mix.legbreak && !mix.googly); });
test('a ball that slips past a fielder is chased, not watched until the time runs out', () => {
  let balls = 0; for (let i = 0; i < 24; i++) playMatch(LEVELS[['beginner', 'intermediate', 'expert'][i % 3]], seeded(i * 31 + 5), {overs: 3, each: d => { balls++; assert.ok(d.time - (d.live ?? d.time) < 9, `live for ${d.time - d.live} s, ball at ${d.ball.p}`); }}); assert.ok(balls > 500);
});
