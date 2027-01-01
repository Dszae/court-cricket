// Everything that is remembered between games. Kept apart from storage so it can be tested, and so scores could go online later.
import {goodCup} from './cup.js';
import {RULES, extras, overs} from './rules.js';

export const KEY = 'court-cricket-2', OLD = 'court-cricket-best', VERSION = 3;
export const KITS = {
  campus: {name: 'Campus blue', shirt: 0x09346b, side: 0x12386b, legs: 0x122a50, trim: 0xf2c230}, brick: {name: 'Court brick', shirt: 0x9c3a24, side: 0x84301e, legs: 0x3b2320, trim: 0xf0d9b0, need: 'first-six'},
  key: {name: 'Key green', shirt: 0x2e6f6a, side: 0x285f5b, legs: 0x173c3b, trim: 0xf4f1e4, need: 'chase-won'}, whites: {name: 'Whites', shirt: 0xf0eee6, side: 0xe8e5da, legs: 0xeceade, trim: 0x10305c, need: 'fifty'}, night: {name: 'Night', shirt: 0x24262c, side: 0x1c1e23, legs: 0x15161a, trim: 0xe8663a, need: 'expert-won'},
  red: {name: 'Bowler red', shirt: 0xa8232b, side: 0x8e1c24, legs: 0x7d1a21, trim: 0xf4f4f0, need: 'three-wickets'}, gold: {name: 'Champions', shirt: 0xd79a12, side: 0xb87f0a, legs: 0x1b2436, trim: 0x1b2436, need: 'cup-won'},
};
export const BATS = {
  classic: {name: 'Classic', wood: '#e0bf84', grip: '#1b1d22', label: '#b3202a', band: '#f4f1e4'}, teal: {name: 'Free throw', wood: '#dcb878', grip: '#1f6f6b', label: '#1f6f6b', band: '#f2c230', need: 'three-sixes'},
  dark: {name: 'Old willow', wood: '#a9763f', grip: '#efe6d0', label: '#2a1c12', band: '#e0bf84', need: 'hundred-balls'}, gold: {name: 'Scoreboard', wood: '#e9d3a2', grip: '#d79a12', label: '#111417', band: '#f2c230', need: 'fifty-sixes'},
  red: {name: 'Cherry', wood: '#d9b27c', grip: '#8e1c24', label: '#8e1c24', band: '#f4f1e4', need: 'match-won'}, night: {name: 'Floodlight', wood: '#c9a46c', grip: '#24262c', label: '#24262c', band: '#e8663a', need: 'cup-won'},
};
export const SKINS = {a: {name: 'Light', tint: 0xffffff}, b: {name: 'Medium', tint: 0xe6d2c0}, c: {name: 'Brown', tint: 0xc4a48c}, d: {name: 'Dark', tint: 0x946f58}};
export const ACHIEVEMENTS = [
  ['first-six', 'Over the line', 'Hit your first six', c => [c.sixes, 1]], ['three-sixes', 'Fresh balls', 'Hit 3 sixes in one innings', c => [c.mostSixes, 3]], ['ten-sixes', 'Clear the hoop', 'Hit 10 sixes in one innings', c => [c.mostSixes, 10]],
  ['fifty', 'Half century', 'Score 50 in one innings', c => [c.highest, 50]], ['chase-won', 'Chased down', 'Win a Run Chase', c => [c.won, 1]], ['expert-won', 'Hard court', 'Win a match or Run Chase on Expert', c => [c.wonExpert, 1]],
  ['perfect-25', 'Clean hitter', 'Time 25 shots perfectly', c => [c.perfect, 25]], ['hundred-balls', 'Regular', 'Face 100 balls', c => [c.balls, 100]], ['runs-500', 'Five hundred', 'Score 500 career runs', c => [c.runs, 500]], ['fifty-sixes', 'Ball collector', 'Hit 50 career sixes', c => [c.sixes, 50]],
  ['match-won', 'Both halves', 'Win a full match', c => [c.fullWon, 1]], ['three-wickets', 'Through the gate', 'Take 3 wickets in one innings', c => [c.bestTook, 3]], ['twenty-wickets', 'Strike bowler', 'Take 20 career wickets', c => [c.took, 20]], ['run-out', 'Direct hit', 'Run a batter out', c => [c.runOuts, 1]], ['cup-won', 'Champions', 'Win the tournament', c => [c.cups, 1]], ['time-50', 'Against the clock', 'Score 50 in a Time Challenge', c => [c.bestTime, 50]],
].map(([id, name, how, progress]) => ({id, name, how, progress}));
const COUNTS = ['runs', 'balls', 'fours', 'sixes', 'wickets', 'matches', 'innings', 'won', 'wonExpert', 'highest', 'mostSixes', 'perfect', 'fullWon', 'ballsBowled', 'conceded', 'took', 'bestTook', 'bestGave', 'runOuts', 'cups', 'bestTime'];
export const SETTINGS = {music: .4, sound: .9, quality: 'auto', camera: 'close', replays: true, shake: true, haptics: true, light: 'afternoon', commentary: true, running: 'auto', fps: false, level: 'beginner', overs: 2};
const CHOICES = {quality: ['auto', 'low', 'medium', 'high', 'ultra'], camera: ['close', 'high'], light: ['moving', 'morning', 'noon', 'afternoon', 'golden', 'evening'], running: ['auto', 'manual'], level: ['beginner', 'intermediate', 'expert'], overs: [1, 2, 5, 10]};

export const empty = () => ({version: VERSION, career: Object.fromEntries(COUNTS.map(k => [k, 0])), history: [], earned: [], kit: 'campus', bat: 'classic', skin: 'a', name: '', cup: null, game: null, settings: {...SETTINGS}, seen: false});
export const cleanName = v => v.replace(/[^\p{L}\p{M}\p{N} .'-]/gu, '').trimStart().slice(0, 14);
const count = v => Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
// A match left half way: {mode, options, game}. options is what it was started with, game is the match as rules.js keeps it.
const goodInnings = s => !!s && ['score', 'balls', 'wickets', 'striker', 'other', 'overs', 'limit', 'quota'].every(k => Number.isInteger(s[k]) && s[k] >= 0) && !!s.rules && !!s.extras && !!s.timing && [s.recent, s.fall, s.order, s.batters, s.bowlers].every(Array.isArray) && [...s.batters, ...s.bowlers].every(p => typeof p?.name === 'string') && !!s.batters[s.striker] && !!s.batters[s.other] && (s.bowler === null || !!s.bowlers[s.bowler]);
const goodGame = (v, cup) => { const o = v?.options, g = v?.game; return !!o && !!g && ['quick', 'cup', 'match', 'custom'].includes(v.mode) && (v.mode !== 'cup' || !!cup && cup.champion === null) && CHOICES.level.includes(o.level) && (o.rules === undefined || o.rules in RULES) && Array.isArray(g.teams) && g.teams.length === 2 && g.teams.every(t => typeof t?.name === 'string' && t.players?.length === 5) && !!g.rules && g.result === null && Array.isArray(g.innings) && g.innings.length > 0 && g.innings.every(goodInnings) && Array.isArray(g.batting) && g.batting.length === g.innings.length && g.batting.every(i => i === 0 || i === 1); };
// Whatever was on the phone, broken or old, comes out as a complete and valid save.
export function repair(text, oldBest) {
  const out = empty(); let raw = null; try { raw = JSON.parse(text); } catch {}
  if (!raw || typeof raw !== 'object') { out.career.highest = count(Number(oldBest)); return out; }
  for (const k of COUNTS) out.career[k] = count(raw.career?.[k]);
  if (Array.isArray(raw.history)) out.history = raw.history.filter(h => h && Number.isFinite(h.score) && Number.isFinite(h.balls) && typeof h.mode === 'string').slice(0, 60).map(h => ({mode: h.mode, level: String(h.level), score: count(h.score), balls: count(h.balls), sixes: count(h.sixes), fours: count(h.fours), wickets: count(h.wickets), why: String(h.why || ''), won: h.won ?? null, at: count(h.at), ...(Array.isArray(h.card) && {card: h.card.slice(0, 6).map(String), took: count(h.took), gave: count(h.gave)})}));
  if (Array.isArray(raw.earned)) out.earned = ACHIEVEMENTS.map(a => a.id).filter(id => raw.earned.includes(id));
  const open = item => item && (!item.need || out.earned.includes(item.need)); if (open(KITS[raw.kit])) out.kit = raw.kit; if (open(BATS[raw.bat])) out.bat = raw.bat; out.seen = raw.seen === true; if (raw.skin in SKINS) out.skin = raw.skin; if (typeof raw.name === 'string') out.name = cleanName(raw.name); if (goodCup(raw.cup)) out.cup = raw.cup; if (goodGame(raw.game, out.cup)) out.game = raw.game;
  if (raw.settings?.light === 'day') out.settings.light = 'afternoon';       // from version 2
  for (const [k, v] of Object.entries(raw.settings || {})) if (k in SETTINGS && typeof v === typeof SETTINGS[k] && (!CHOICES[k] || CHOICES[k].includes(v))) out.settings[k] = typeof v === 'number' && !CHOICES[k] ? Math.min(1, Math.max(0, v)) : v;
  return out;
}
const add = (save, c, row) => { const earned = ACHIEVEMENTS.filter(a => { const [have, want] = a.progress(c); return have >= want && !save.earned.includes(a.id); }); return {save: {...save, career: c, history: [row, ...save.history].slice(0, 60), earned: [...save.earned, ...earned.map(a => a.id)]}, earned}; };
const bat = (c, s, runs) => { c.runs += runs; c.balls += s.balls; c.fours += s.fours; c.sixes += s.sixes; c.wickets += s.wickets; c.innings++; c.perfect += s.timing.perfect; c.highest = Math.max(c.highest, s.score); c.mostSixes = Math.max(c.mostSixes, s.sixes); };
// Adds a finished solo innings. Practice never counts.
export function record(save, s, at = 0) {
  if (s.mode === 'practice' || !s.balls) return {save, earned: []};
  const c = {...save.career}; bat(c, s, s.score - s.extras); if (s.mode === 'time') c.bestTime = Math.max(c.bestTime, s.score);
  return add(save, c, {mode: s.mode, level: s.level, score: s.score, balls: s.balls, sixes: s.sixes, fours: s.fours, wickets: s.wickets, why: s.over?.why || '', won: null, at});
}
// Adds a finished match. me: which team is the player's. In a chase there is nothing to bowl.
export function recordMatch(save, m, {mode, level, me = 0, champion = false}, at = 0) {
  const c = {...save.career}, won = m.result.winner === null ? null : m.result.winner === me, mine = m.innings.filter((s, i) => m.batting[i] === me), theirs = m.innings.filter((s, i) => m.batting[i] !== me), sum = (list, f) => list.reduce((a, s) => a + f(s), 0);
  for (const s of mine) if (s.balls || s.score) bat(c, s, s.score - extras(s)); const took = sum(theirs, s => sum(s.bowlers, b => b.wickets)), gave = sum(theirs, s => sum(s.bowlers, b => b.runs));
  c.ballsBowled += sum(theirs, s => s.balls); c.conceded += gave; c.took += took; c.runOuts += sum(theirs, s => s.batters.filter(b => b.how === 'runout').length); if (took > c.bestTook || took && took === c.bestTook && gave < c.bestGave) { c.bestTook = took; c.bestGave = gave; }
  if (mode === 'match') { c.matches++; if (won) c.won++; } else if (won) c.fullWon++; if (won && level === 'expert') c.wonExpert++; if (champion) c.cups++;
  return add(save, c, {mode, level, score: sum(mine, s => s.score), balls: sum(mine, s => s.balls), sixes: sum(mine, s => s.sixes), fours: sum(mine, s => s.fours), wickets: sum(mine, s => s.wickets), why: m.result.why, won, at, took, gave, card: m.innings.map(s => `${s.side} ${s.score}-${s.wickets} (${overs(s.balls)})`)});
}
// The text a player shares. Plain, so any app can take it.
export const summary = row => ['Court Cricket, Thapathali Campus', ...(row.card || [`${row.score} runs off ${row.balls} balls, ${row.sixes} sixes`]), row.why].filter(Boolean).join('\n');
export const strike = h => h.balls ? h.score / h.balls * 100 : 0;
// The local leaderboard. An online one only has to return rows of the same shape.
export const BOARDS = {score: ['Highest score', h => h.score, h => String(h.score)], strike: ['Best strike rate', h => h.balls >= 6 ? strike(h) : 0, h => strike(h).toFixed(0)], sixes: ['Most sixes', h => h.sixes, h => String(h.sixes)], best: ['Best innings', h => h.score + h.sixes * 2 + h.fours + strike(h) / 10 + (h.won ? 15 : 0), h => `${h.score} (${h.balls})`]};
export const board = (history, kind) => history.map(h => ({...h, value: BOARDS[kind][1](h), shown: BOARDS[kind][2](h)})).filter(h => h.value > 0).sort((a, b) => b.value - a.value).slice(0, 10);
