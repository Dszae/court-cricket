// Everything that is remembered between games. Kept apart from storage so it can be tested, and so scores could go online later.
export const KEY = 'court-cricket-2', OLD = 'court-cricket-best', VERSION = 2;
export const KITS = {
  campus: {name: 'Campus blue', shirt: 0x09346b, side: 0x12386b, legs: 0x122a50, trim: 0xf2c230}, brick: {name: 'Court brick', shirt: 0x9c3a24, side: 0x84301e, legs: 0x3b2320, trim: 0xf0d9b0, need: 'first-six'},
  key: {name: 'Key green', shirt: 0x2e6f6a, side: 0x285f5b, legs: 0x173c3b, trim: 0xf4f1e4, need: 'chase-won'}, whites: {name: 'Whites', shirt: 0xf0eee6, side: 0xe8e5da, legs: 0xeceade, trim: 0x10305c, need: 'fifty'}, night: {name: 'Night', shirt: 0x24262c, side: 0x1c1e23, legs: 0x15161a, trim: 0xe8663a, need: 'expert-won'},
};
export const BATS = {
  classic: {name: 'Classic', wood: '#e0bf84', grip: '#1b1d22', label: '#b3202a', band: '#f4f1e4'}, teal: {name: 'Free throw', wood: '#dcb878', grip: '#1f6f6b', label: '#1f6f6b', band: '#f2c230', need: 'three-sixes'},
  dark: {name: 'Old willow', wood: '#a9763f', grip: '#efe6d0', label: '#2a1c12', band: '#e0bf84', need: 'hundred-balls'}, gold: {name: 'Scoreboard', wood: '#e9d3a2', grip: '#d79a12', label: '#111417', band: '#f2c230', need: 'fifty-sixes'},
};
export const ACHIEVEMENTS = [
  ['first-six', 'Over the line', 'Hit your first six', c => [c.sixes, 1]], ['three-sixes', 'Fresh balls', 'Hit 3 sixes in one innings', c => [c.mostSixes, 3]], ['ten-sixes', 'Clear the hoop', 'Hit 10 sixes in one innings', c => [c.mostSixes, 10]],
  ['fifty', 'Half century', 'Score 50 in one innings', c => [c.highest, 50]], ['chase-won', 'Chased down', 'Win a Run Chase', c => [c.won, 1]], ['expert-won', 'Hard court', 'Win a Run Chase on Expert', c => [c.wonExpert, 1]],
  ['perfect-25', 'Clean hitter', 'Time 25 shots perfectly', c => [c.perfect, 25]], ['hundred-balls', 'Regular', 'Face 100 balls', c => [c.balls, 100]], ['runs-500', 'Five hundred', 'Score 500 career runs', c => [c.runs, 500]], ['fifty-sixes', 'Ball collector', 'Hit 50 career sixes', c => [c.sixes, 50]],
].map(([id, name, how, progress]) => ({id, name, how, progress}));
const COUNTS = ['runs', 'balls', 'fours', 'sixes', 'wickets', 'matches', 'innings', 'won', 'wonExpert', 'highest', 'mostSixes', 'perfect'];
export const SETTINGS = {music: .4, sound: .9, quality: 'auto', camera: 'close', replays: true, shake: true, haptics: true, light: 'day', fps: false, level: 'beginner', overs: 2};
const CHOICES = {quality: ['auto', 'low', 'medium', 'high'], camera: ['close', 'high'], light: ['day', 'evening'], level: ['beginner', 'intermediate', 'expert'], overs: [2, 5]};

export const empty = () => ({version: VERSION, career: Object.fromEntries(COUNTS.map(k => [k, 0])), history: [], earned: [], kit: 'campus', bat: 'classic', settings: {...SETTINGS}, seen: false});
const count = v => Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
// Whatever was on the phone, broken or old, comes out as a complete and valid save.
export function repair(text, oldBest) {
  const out = empty(); let raw = null; try { raw = JSON.parse(text); } catch {}
  if (!raw || typeof raw !== 'object') { out.career.highest = count(Number(oldBest)); return out; }
  for (const k of COUNTS) out.career[k] = count(raw.career?.[k]);
  if (Array.isArray(raw.history)) out.history = raw.history.filter(h => h && Number.isFinite(h.score) && Number.isFinite(h.balls) && typeof h.mode === 'string').slice(0, 60).map(h => ({mode: h.mode, level: String(h.level), score: count(h.score), balls: count(h.balls), sixes: count(h.sixes), fours: count(h.fours), wickets: count(h.wickets), why: String(h.why || ''), won: h.won ?? null, at: count(h.at)}));
  if (Array.isArray(raw.earned)) out.earned = ACHIEVEMENTS.map(a => a.id).filter(id => raw.earned.includes(id));
  const open = item => item && (!item.need || out.earned.includes(item.need)); if (open(KITS[raw.kit])) out.kit = raw.kit; if (open(BATS[raw.bat])) out.bat = raw.bat; out.seen = raw.seen === true;
  for (const [k, v] of Object.entries(raw.settings || {})) if (k in SETTINGS && typeof v === typeof SETTINGS[k] && (!CHOICES[k] || CHOICES[k].includes(v))) out.settings[k] = typeof v === 'number' && !CHOICES[k] ? Math.min(1, Math.max(0, v)) : v;
  return out;
}
// Adds a finished innings. Practice never counts. In a chase only your own runs are yours.
export function record(save, s, at = 0) {
  if (s.mode === 'practice' || !s.balls) return {save, earned: []};
  const c = {...save.career}, m = s.mode === 'match'; c.runs += s.score - s.extras; c.balls += s.balls; c.fours += s.fours; c.sixes += s.sixes; c.wickets += s.wickets; c.innings++; c.perfect += s.timing.perfect; if (m) { c.matches++; if (s.over?.won) { c.won++; if (s.level === 'expert') c.wonExpert++; } }
  c.highest = Math.max(c.highest, s.score); c.mostSixes = Math.max(c.mostSixes, s.sixes);
  const earned = ACHIEVEMENTS.filter(a => { const [have, want] = a.progress(c); return have >= want && !save.earned.includes(a.id); });
  const row = {mode: s.mode, level: s.level, score: s.score, balls: s.balls, sixes: s.sixes, fours: s.fours, wickets: s.wickets, why: s.over?.why || '', won: s.over?.won ?? null, at};
  return {save: {...save, career: c, history: [row, ...save.history].slice(0, 60), earned: [...save.earned, ...earned.map(a => a.id)]}, earned};
}
export const strike = h => h.balls ? h.score / h.balls * 100 : 0;
// The local leaderboard. An online one only has to return rows of the same shape.
export const BOARDS = {score: ['Highest score', h => h.score, h => String(h.score)], strike: ['Best strike rate', h => h.balls >= 6 ? strike(h) : 0, h => strike(h).toFixed(0)], sixes: ['Most sixes', h => h.sixes, h => String(h.sixes)], best: ['Best innings', h => h.score + h.sixes * 2 + h.fours + strike(h) / 10 + (h.won ? 15 : 0), h => `${h.score} (${h.balls})`]};
export const board = (history, kind) => history.map(h => ({...h, value: BOARDS[kind][1](h), shown: BOARDS[kind][2](h)})).filter(h => h.value > 0).sort((a, b) => b.value - a.value).slice(0, 10);
