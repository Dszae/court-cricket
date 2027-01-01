// Whole games played through match.js, with a stand-in for the graphics chip.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {Match, LETGO, judgeRelease} from '../src/match.js';
import {ballShadow} from '../src/scene.js';
import {seeded} from '../src/brain.js';
import {mySide, newCup, rival} from '../src/cup.js';
import {empty, repair} from '../src/career.js';
import {FREEZE, QUALITY, SWING} from '../src/config.js';
import {file, json} from './help.mjs';

const buffer = f => { const b = readFileSync(file(f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, bodies = ['batter', 'bowler', 'umpire'];
const info = {court: json('assets/court/court.json'), ...Object.fromEntries(bodies.map(b => [b, json(`assets/players/${b}.json`)]))}, data = {court: buffer('assets/court/court.bin'), ...Object.fromEntries(bodies.map(b => [b, buffer(`assets/players/${b}.bin`)]))};
const maps = new Proxy({}, {get: (o, k) => o[k] ??= new THREE.Texture(), ownKeys: () => []}), renderer = {shadowMap: {}, info: {reset() {}}, extensions: {has: () => false}, clear() {}, render() {}, setRenderTarget() {}, setClearColor() {}};
const open = (seed, tell) => new Match(renderer, {data, maps}, info, tell, QUALITY.low, seeded(seed));
// Plays like a fair player would until the game is over. Returns everything the match told the app.
function play(options, {seed = 7, late = 0, each = () => {}, setup = () => {}, limit = 40000} = {}) {
  const told = []; let end = null; const m = open(seed, (kind, d) => { if (kind !== 'roll' && kind !== 'step') told.push([kind, d]); if (kind === 'over') end = d; }); setup(m); m.start(options);
  for (let i = 0; !end && i < limit; i++) {
    if (m.phase === 'choose') { const can = told.findLast(([k]) => k === 'choose')[1].filter(b => b.can); m.choose(can[0].i); } else if (m.phase === 'aim') { m.point(.05, .1); m.bowl(); } else if (m.phase === 'break') m.resume();
    if (m.phase === 'ready' && m.bowling && m.clock > LETGO - .02) m.letGo(); const d = m.delivery; if (m.phase === 'ball' && m.mine && d.swungAt === null && d.time >= d.ideal.t - SWING.lead + late) m.swing({aim: (i % 7 - 3) * .2, loft: i % 3 > 0, power: 1});
    if (m.phase === 'result' || m.phase === 'intro') m.skip(); m.update(1 / 30); each(m, i);
  }
  return {m, told, end, results: told.filter(([k]) => k === 'result').map(([, d]) => d)};
}
const teams = () => [mySide('Asha', 'campus'), rival(seeded(4))];

test('a full match is played by both sides and ends with a result', () => {
  for (const [first, rules] of [[0, 'campus'], [1, 'standard']]) {
    const {end, results, told} = play({mode: 'quick', level: 'intermediate', overs: 1, rules, teams: teams(), first}, {seed: 11 + first}); assert.ok(end?.game.result, 'it finished'); assert.ok(end.game.innings.length >= 2); assert.ok(told.some(([k]) => k === 'break') && told.some(([k]) => k === 'aim') && told.some(([k]) => k === 'choose'));
    for (const s of end.game.innings) assert.equal(s.score, s.batters.reduce((n, b) => n + b.runs, 0) + Object.values(s.extras).reduce((a, b) => a + b, 0)); assert.ok(results.some(r => r.mine) && results.some(r => !r.mine));
  }
});
test('a run chase stops at the target or when the side is out', () => { const {end} = play({mode: 'match', level: 'beginner', overs: 2, teams: teams()}); const s = end.game.innings[0]; assert.equal(end.game.innings.length, 1); assert.ok(s.over && s.target > 0); assert.equal(end.game.result.winner === 0, s.score >= s.target); });
test('Six Challenge ends on a missed ball, and Time Challenge on the clock', () => {
  const six = play({mode: 'six', level: 'beginner'}, {late: .4}); assert.ok(six.end.innings.over); assert.ok(six.results.length <= 2);
  const time = play({mode: 'time', level: 'intermediate'}); assert.equal(time.end.innings.over.why, 'Time is up'); assert.ok(time.end.innings.balls > 8, `${time.end.innings.balls} balls`);
});
test('practice gives the chosen delivery and never ends by itself', () => { const {end, results} = play({mode: 'practice', level: 'expert'}, {limit: 1200, setup: m => { m.practice.type = 'googly'; }}); assert.equal(end, null); assert.ok(results.length > 2 && results.every(r => r.thrown.name === 'Googly')); });
test('a replay shows exactly the ball that was played', () => {
  const live = [], again = []; let last, shown; const seen = m => { const d = m.delivery; if (d?.result && m.phase === 'result' && last !== m.tape && m.tape.kind) { last = m.tape; live.push([m.tape.seed, d.result.how, d.hitAt, d.caught]); } };
  const m = open(23, () => {}); m.start({mode: 'quick', level: 'intermediate', overs: 2, rules: 'campus', teams: teams(), first: 0}); m.manual = true; let called = false;
  for (let i = 0; i < 30000 && again.length < 4 && m.phase !== 'over'; i++) {
    if (m.phase === 'choose') m.choose([0, 2, 3, 4].find(k => m.innings.last !== k)); else if (m.phase === 'aim') { m.bowl(); } else if (m.phase === 'break') m.resume(); else if (m.phase === 'intro') m.skip();
    const d = m.delivery; if (m.phase === 'ready') called = false; if (m.phase === 'ball' && m.mine && d.swungAt === null && d.time >= d.ideal.t - SWING.lead + .03) m.swing({aim: .4 - i % 3 * .4, loft: i % 2 > 0, power: 1}); if (m.phase === 'ball' && m.mine && d.hit && !called) { called = true; m.call(true); }
    m.update(1 / 30); seen(m); if (m.phase === 'replay' && shown !== m.tape) { shown = m.tape; const e = m.delivery; let k = 0; while (!e.result && k++ < 4000) m.play(1 / 240); again.push([m.tape.seed, e.result.how, e.hitAt, e.caught]); }
  }
  assert.ok(again.length >= 2, `${again.length} replays`); assert.deepEqual(again, live.slice(0, again.length));
});
test('a hard clean hit holds the ball on the bat for a moment, and a defended one does not', () => {
  const hit = shot => { let e; const m = open(9, (kind, d) => { if (kind === 'bat' && m.phase === 'ball') e ??= d; }); m.start({mode: 'practice', level: 'beginner'}); for (let i = 0; !e && i < 2000; i++) { const d = m.delivery; if (m.phase === 'ball' && d.swungAt === null && d.time >= d.ideal.t - SWING.lead) m.swing(shot); m.update(1 / 60); } return {m, e}; };
  const {m, e} = hit({aim: 0, loft: true, power: 1}), from = m.delivery.time; assert.ok(e.force > FREEZE.force && e.middle > FREEZE.middle); assert.ok(from - m.delivery.hitAt < .01, 'stopped at the bat');
  for (let i = 0; i < 4; i++) m.update(1 / 60); assert.ok(m.delivery.time - from < .02, 'held'); for (let i = 0; i < 4; i++) m.update(1 / 60); assert.ok(m.delivery.time - from > .04, 'let go'); assert.equal(m.still, 0);
  assert.equal(hit({defend: true}).m.still, 0);
});
test('letting go late is a no-ball, and a clean release is the most accurate', () => { assert.equal(judgeRelease(LETGO + .09).noball, true); assert.equal(judgeRelease(LETGO + .05).noball, false); assert.ok(judgeRelease(LETGO).wild < judgeRelease(LETGO - .05).wild && judgeRelease(LETGO - .05).wild < judgeRelease(LETGO - .3).wild); assert.ok(judgeRelease(null).wild > 2); });

test('a solo game after a full match carries nothing over from it', () => {
  const told = []; const m = open(5, (kind, d) => told.push([kind, d])); m.start({mode: 'quick', level: 'intermediate', overs: 1, rules: 'campus', teams: teams(), first: 0}); m.stop(); told.length = 0; m.start({mode: 'six', level: 'expert'});
  for (let i = 0; i < 2000 && !told.some(([k]) => k === 'result'); i++) m.update(1 / 60);
  const result = told.find(([k]) => k === 'result')[1]; assert.equal(result.game, null); assert.equal(result.lost, true); m.stop(); m.update(1 / 60);
});

test('feet and hands land where they are sent, and the batter stands on the floor', () => {
  const m = open(3, () => {}), miss = (r, bone, to) => Math.hypot(...to.map((v, i) => r.at(bone)[i] - v));
  for (const r of [m.batter.rig, m.bowler.rig, m.umpire.rig]) {
    r.reset(); r.torso([0, r.hip * .9, 0], 0, 0, 0, 0, 0, 0); r.foot('Left', .16, 0, .15, 0); r.foot('Right', -.16, 0, -.1, 0); r.hand('Left', [.3, r.hip * .95, .25], [.5, -.7, .3]); r.forward();
    assert.ok(miss(r, 'LeftFoot', [.16, r.ankle, .15]) < .005); assert.ok(miss(r, 'RightFoot', [-.16, r.ankle, -.1]) < .005); assert.ok(miss(r, 'LeftHand', [.3, r.hip * .95, .25]) < .005);
  }
  m.start({mode: 'six', level: 'beginner'}); while (m.phase !== 'ready' || m.clock < -1) m.update(1 / 60);
  for (const side of ['LeftFoot', 'RightFoot']) assert.ok(Math.abs(m.batter.rig.at(side)[1] - m.batter.rig.ankle) < .01, side);
});

test('the shadow under the ball grows and fades with height', () => {
  const at = [.036, .5, 2, 8].map(ballShadow); for (let i = 1; i < at.length; i++) assert.ok(at[i].size > at[i - 1].size && at[i].dark < at[i - 1].dark && at[i].dark > 0);
});
test('the sun travels to a new hour instead of jumping, and gets there', () => {
  const {court} = open(3, () => {}), from = court.hour; court.at(7.6); court.prepare(renderer, 1); let was = court.hour, most = 0; assert.ok(Math.abs(was - from) < .5);
  for (let t = 1; t < 8; t += 1 / 60) { court.prepare(renderer, t); most = Math.max(most, Math.abs(court.hour - was)); was = court.hour; } assert.equal(court.hour, 7.6); assert.ok(most < .5, `jumped ${most} hours in a frame`);
});
test('sixes, fours and broken stumps each get their own camera', () => {
  const seen = new Set(), watch = {each: m => { if (m.phase === 'result') for (let i = 0; i < 12; i++) m.update(1 / 30); seen.add(m.view.scene); assert.ok([m.view.eye.x, m.view.eye.y, m.view.eye.z, m.view.camera.fov].every(Number.isFinite)); }};
  for (const [seed, late] of [[7, 0], [8, .03], [9, .4]]) play({mode: 'time', level: 'beginner'}, {seed, late, ...watch, limit: 6000}); for (const s of ['six', 'rope', 'wicket']) assert.ok(seen.has(s), `never saw ${s}, only ${[...seen]}`);
});
test('a six is called only once the ball has come down', () => {
  let sixes = 0, seconds; const told = []; const m = open(7, (kind, d) => { if (kind !== 'result') return; told.push(d); if (!d.six) return; sixes++; const {ball, held} = m.delivery; assert.ok(held || ball.rolling || ball.bounces > 0 || ball.p[2] < -27.2 && ball.p[1] < 1.9, `called in the air at ${ball.p}`); }); m.start({mode: 'time', level: 'beginner'});
  let flying = 0; for (let i = 0; i < 9000 && m.phase !== 'over'; i++) { const d = m.delivery; if (m.phase === 'ball' && d.swungAt === null && d.time >= d.ideal.t - SWING.lead) m.swing({aim: 0, loft: true, power: 1}); const up = m.up; seconds = m.innings.seconds; m.update(1 / 60); if (up && m.up) { flying++; assert.equal(m.phase, 'ball'); assert.equal(m.view.scene, 'six'); assert.equal(m.innings.seconds, seconds, 'the clock waits'); } }
  assert.ok(sixes > 2 && flying > sixes * 10, `${sixes} sixes, ${flying} frames`); assert.equal(m.innings.sixes, sixes); assert.equal(m.innings.balls, told.filter(r => r.kind !== 'wide').length);
});
test('a match closed part way carries on from there, and a broken one is dropped', () => {
  const options = {teams: teams(), first: 1, overs: 1, level: 'beginner', rules: 'campus'}, saves = play({mode: 'quick', ...options}).told.filter(([k]) => k === 'score').map(([, d]) => JSON.stringify({...empty(), game: {mode: 'quick', options, game: d.game}})); assert.ok(saves.length > 12);
  for (const [n, text] of saves.entries()) {
    const {game} = repair(text); assert.deepEqual(game, JSON.parse(text).game); if (n % 4 && n < saves.length - 1) continue; const {end, told} = play({mode: 'quick', ...game.options, game: game.game}), was = game.game.innings; assert.ok(end?.game.result); assert.deepEqual(told[0][1].game, game.game);
    for (const [i, s] of was.entries()) assert.ok(end.game.innings[i].balls >= s.balls && end.game.innings[i].score >= s.score); assert.deepEqual(end.game.innings.slice(0, was.length - 1), was.slice(0, -1));
  }
  const good = JSON.parse(saves[5]), broken = f => { const s = structuredClone(good); f(s.game); return repair(JSON.stringify(s)).game; };
  for (const f of [g => { g.game.innings = []; }, g => { g.game.innings[0].striker = 9; }, g => { g.game.teams.pop(); }, g => { g.options.level = 'god'; }, g => { delete g.options; }, g => { g.mode = 'six'; }, g => { g.mode = 'cup'; }, g => { g.game.innings[0].batters[0] = null; }]) assert.equal(broken(f), null);
  assert.ok(repair(JSON.stringify({...good, cup: newCup(), game: {...good.game, mode: 'cup'}})).game);
});
test('the backboard never fills a phone screen while the player bowls', () => {
  const b = info.court.walls.find(w => w.kind === 'board' && w.a[1] < -10), corners = [b.a, b.b].flatMap(([x, z]) => [b.bottom, b.top].map(y => [x, y, z])); let frames = 0, most = 0;
  for (const seed of [3, 11, 24, 40]) play({mode: 'quick', teams: teams(), first: 1, overs: 1, level: 'intermediate'}, {seed, setup: m => m.size(375, 812), each: m => {
    if (!m.bowling || m.phase !== 'ball' || !m.delivery?.hit) return; frames++; const c = m.view.camera; c.updateMatrixWorld(); const seen = corners.map(p => new THREE.Vector3(...p)); if (seen.some(v => v.clone().applyMatrix4(c.matrixWorldInverse).z > -.3)) return;       // beside or behind the camera
    const at = seen.map(v => v.project(c)), side = k => { const all = at.map(v => Math.min(1, Math.max(-1, v[k]))); return (Math.max(...all) - Math.min(...all)) / 2; }; most = Math.max(most, side('x') * side('y'));
  }});
  assert.ok(frames > 200); assert.ok(most < .12, `it covers ${(most * 100).toFixed(0)}% of the screen`);
});
