import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BALL, COURT, TIMING} from '../src/config.js';
import {MODES, SECONDS, judgeTiming, newSolo, tally, tick} from '../src/scoring.js';
import {ACHIEVEMENTS, SETTINGS, board, empty, record, recordMatch, repair, summary} from '../src/career.js';
import {goodCup, newCup, nextGame, report, table, mySide, rival} from '../src/cup.js';
import {CAMPUS, advance, apply, changeBowler, current, newMatch, replace} from '../src/rules.js';
import {ball, file, many, random, real} from './help.mjs';

const four = {kind: 'runs', runs: 4}, six = {kind: 'runs', runs: 6}, one = {kind: 'runs', runs: 1}, dot = {kind: 'dot', runs: 0, why: 'Missed'}, out = {kind: 'out', runs: 0, why: 'Bowled'};
test('timing words', () => { const hit = {middle: .9}; assert.equal(judgeTiming(0, hit, TIMING), 'PERFECT!'); assert.equal(judgeTiming(.03, hit, TIMING), 'GOOD TIMING'); assert.equal(judgeTiming(.06, hit, TIMING), 'EARLY'); assert.equal(judgeTiming(-.06, hit, TIMING), 'LATE'); assert.equal(judgeTiming(.2, hit, TIMING), 'VERY EARLY'); assert.equal(judgeTiming(0, {...hit, edged: true, side: .1}, TIMING), 'OUTSIDE EDGE'); });
test('Six Challenge: a dot is out, a six gives six fresh balls, six balls without one ends it', () => {
  assert.match(tally(newSolo(), dot).over.why, /dot ball/); let s = newSolo(); for (let i = 0; i < 5; i++) s = tally(s, four); assert.equal(s.left, 1); assert.ok(!s.over); s = tally(s, six); assert.deepEqual([s.left, s.score, s.sixes], [6, 26, 1]); for (let i = 0; i < 6; i++) { assert.ok(!s.over); s = tally(s, one); } assert.match(s.over.why, /without a six/);
});
test('Practice never ends', () => { let s = newSolo('practice'); for (let i = 0; i < 40; i++) s = tally(s, i % 2 ? out : dot); assert.ok(!s.over); assert.equal(s.balls, 40); });
test('Time Challenge: the clock runs, a wicket costs ten seconds, and a live ball is played out', () => {
  let s = newSolo('time'); assert.equal(s.seconds, SECONDS); s = tick(s, 30); s = tally(s, out); assert.equal(s.seconds, SECONDS - 40); assert.ok(!s.over); s = tick(s, 500, true); assert.equal(s.seconds, 0); assert.ok(!s.over); s = tally(s, six); assert.equal(s.score, 6); assert.equal(tick(s, 0).over.why, 'Time is up');
});
test('saves: broken, old and odd data come back valid', () => {
  for (const bad of [null, '', '{', '[]', '5', '{"career":{"runs":-4,"sixes":"x"},"history":[null,{"score":"a"}],"earned":["nope"],"kit":"night","settings":{"level":"god","music":9,"extra":1,"shake":"yes"}}']) { const s = repair(bad, '31'); assert.equal(s.career.runs, 0); assert.equal(s.kit, 'campus'); assert.equal(s.settings.level, SETTINGS.level); assert.equal(s.settings.shake, true); assert.ok(s.settings.music <= 1 && !('extra' in s.settings)); }
  assert.equal(repair(null, '31').career.highest, 31); let s = empty(), i = newSolo(); for (const r of [six, six, six, dot]) i = tally(i, r); const r = record(s, i, 5);  assert.deepEqual(r.earned.map(a => a.id), ['first-six', 'three-sixes']); assert.deepEqual(repair(JSON.stringify(r.save)), r.save); assert.equal(record(s, tally(newSolo('practice'), six)).save, s); assert.equal(board(r.save.history, 'sixes')[0].value, 3); assert.equal(new Set(ACHIEVEMENTS.map(a => a.id)).size, ACHIEVEMENTS.length);
});
// Plays a match where the player's side scores mine and the others theirs, in one over each.
function match(mine, theirs) { let m = newMatch([mySide('Asha', 'campus'), rival(random)], {rules: CAMPUS, overs: 1}); for (const total of [mine, theirs]) { for (let i = 0; i < 6; i++) { let s = current(m); if (s.over) break; if (s.bowler === null) s = changeBowler(s, 0); const runs = Math.min(6, Math.max(0, total - s.score)); s = apply(s, {runs, boundary: runs === 4 || runs === 6}); m = replace(m, s); } m = advance(m); } return m; }
test('a match is saved with both innings, and wins count', () => {
  const m = match(20, 8); assert.equal(m.result.winner, 0); const r = recordMatch(empty(), m, {mode: 'quick', level: 'expert'}, 9), c = r.save.career; assert.deepEqual([c.runs, c.balls, c.ballsBowled, c.conceded, c.fullWon, c.matches, c.wonExpert], [20, 6, 6, 8, 1, 0, 1]); assert.ok(r.earned.some(a => a.id === 'match-won'));
  assert.deepEqual(repair(JSON.stringify(r.save)), r.save); assert.match(summary(r.save.history[0]), /Campus XI 20-0 \(1\.0\)[\s\S]*won by 12 runs/); assert.equal(recordMatch(empty(), match(5, 9), {mode: 'quick', level: 'beginner'}).save.career.fullWon, 0);
});
test('a version 2 save keeps everything', () => { const old = {version: 2, career: {runs: 90, sixes: 7}, history: [{mode: 'match', level: 'beginner', score: 30, balls: 12, won: true}], earned: ['first-six'], kit: 'brick', bat: 'classic', settings: {light: 'day', music: .2}}, s = repair(JSON.stringify(old)); assert.equal(s.career.runs, 90); assert.equal(s.career.took, 0); assert.equal(s.kit, 'brick'); assert.equal(s.settings.light, 'afternoon'); assert.equal(s.settings.music, .2); assert.equal(s.history.length, 1); assert.equal(s.cup, null); });
test('names are cleaned, in any script', () => { const name = n => repair(JSON.stringify({name: n})).name; assert.equal(name('  <b>राम</b>'), 'bरामb'); assert.equal(name('दीपेश'), 'दीपेश'); assert.ok(name('x'.repeat(50)).length <= 14); });
test('the tournament: three rounds, a table, a final and one champion', () => {
  for (let k = 0; k < 40; k++) {
    let cup = newCup({random}), games = 0; assert.equal(new Set(cup.teams).size, 4); while (nextGame(cup)) { games++; const won = random() < .5; cup = report(cup, {runs: won ? [20, 12] : [9, 15], balls: [12, 12], won}, random); assert.deepEqual(repair(JSON.stringify({cup})).cup, cup); }
    assert.ok(games === 3 || games === 4); assert.equal(cup.played.filter(g => !g.final).length, 6); assert.equal(cup.played.filter(g => g.final).length, 1); assert.ok(cup.champion >= 0); assert.equal(table(cup).reduce((a, r) => a + r.points, 0), 12); assert.ok(table(cup).every(r => r.played === 3));
  }
  assert.ok(!goodCup({teams: ['a']}) && !goodCup(null) && !goodCup({...newCup(), champion: 9}));
});
test('the packed court is complete, and no two packed files share a name on Android', () => {
  const at = file, c = JSON.parse(readFileSync(at('assets/court/court.json'))), bin = readFileSync(at('assets/court/court.bin')); assert.equal(bin.length, c.points * c.stride + (c.indices + c.blockers[1]) * 4 + c.blockers[0] * 12); assert.ok(c.indices / 3 < 80000, 'light enough for a phone'); const world = real; const got = many(30, () => ball(0, {}, {world})).map(d => d.result.runs + (d.result.how || '')); assert.ok(got.filter(r => r === '6').length > 27, got.join()); assert.ok(Math.abs(2 * COURT.side - 80 * .16) < .01 && Math.abs(COURT.front - (525 - 384) * .16) < .01); assert.equal(Object.keys(MODES).length, 7);
  const names = [...(readFileSync(at('src/files.js'), 'utf8') + readFileSync(at('src/sound.js'), 'utf8')).matchAll(/require\('\.\.\/(assets\/[^']+)\.(?!json)\w+'\)/g)].map(m => m[1]); assert.ok(names.length > 20); assert.equal(new Set(names).size, names.length);
});
