// The rules of each mode. Plain data in, plain data out.
export const MODES = {
  six: {name: 'Six Challenge', about: 'Hit a six within six balls and you get six more. Hitting a backboard is six too. Miss a ball or leave it and you are out. So is a hit over the Library or H Block, except an edge.', rules: {wides: false}},
  match: {name: 'Run Chase', about: 'Chase a target. Normal rules, but a ball hit over the Library or H Block is out, unless you edged it.', rules: {wides: true}},
  practice: {name: 'Practice', about: 'Pick a delivery and bat as long as you like. Nothing counts against you.', rules: {wides: false}},
};
const PAR = {beginner: 5, intermediate: 7.5, expert: 10}, NAMES = ['You', 'Partner', 'Number 3', 'Number 4', 'Number 5', 'Number 6'];
const batter = name => ({name, runs: 0, balls: 0, fours: 0, sixes: 0, out: ''});
export function newInnings(mode = 'six', level = 'intermediate', {overs = 2, random = Math.random} = {}) {
  const s = {mode, level, score: 0, balls: 0, wickets: 0, fours: 0, sixes: 0, extras: 0, left: 6, recent: [], batters: [batter(NAMES[0])], striker: 0, other: null, bowler: {balls: 0, runs: 0, wickets: 0}, timing: {perfect: 0, good: 0, poor: 0, missed: 0}, over: null};
  if (mode === 'match') Object.assign(s, {overs, limit: overs + 1, target: Math.round(overs * PAR[level] + (random() - .3) * overs * 2) + 1, batters: [batter(NAMES[0]), batter(NAMES[1])], other: 1});
  return s;
}
export const rate = (runs, balls) => balls ? runs / balls * 6 : 0;
export const overs = balls => `${Math.floor(balls / 6)}.${balls % 6}`;
export const needed = s => ({runs: s.target - s.score, balls: s.overs * 6 - s.balls});
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : word.endsWith('x') ? 'es' : 's'}`;

// Adds one finished ball. result: {kind: runs | dot | wide | out, runs, why, how}
export function tally(was, result) {
  const s = {...was, batters: was.batters.map(b => ({...b})), bowler: {...was.bowler}}, {kind, runs} = result, me = s.batters[s.striker], practice = s.mode === 'practice', lost = kind === 'out' || s.mode === 'six' && kind === 'dot' && !result.how;       // how is only set once the bat has touched the ball
  s.recent = [...was.recent, kind === 'wide' ? runs ? 'Wd' : '·' : lost ? 'W' : String(runs || '·')].slice(-12); s.score += runs; s.bowler.runs += runs;
  if (kind === 'wide' && runs) s.extras += runs;       // it doesn't use up a ball
  else {
    s.balls++; s.bowler.balls++; me.balls++; me.runs += runs; if (runs === 4) { s.fours++; me.fours++; } if (runs === 6) { s.sixes++; me.sixes++; }
    if (lost) { s.wickets++; s.bowler.wickets++; me.out = result.why || 'Out'; }
  }
  if (practice) return s;
  if (s.mode === 'six') {
    s.left = runs === 6 ? 6 : kind === 'wide' ? s.left : s.left - 1;
    if (lost) s.over = {won: null, why: kind === 'dot' ? `${result.why}, dot ball` : result.why}; else if (!s.left) s.over = {won: null, why: 'Six balls without a six'};
    return s;
  }
  if (runs % 2 && kind !== 'wide') [s.striker, s.other] = [s.other, s.striker];
  if (lost && s.wickets < s.limit) { s.batters.push(batter(NAMES[s.batters.length])); s.striker = s.batters.length - 1; }
  if (!(kind === 'wide' && runs) && s.balls % 6 === 0) [s.striker, s.other] = [s.other, s.striker];
  const all = s.overs * 6;
  if (s.score >= s.target) s.over = {won: true, why: `Won by ${plural(s.limit - s.wickets, 'wicket')}`};
  else if (s.wickets >= s.limit || s.balls >= all) s.over = s.score === s.target - 1 ? {won: null, why: 'Scores level, match tied'} : {won: false, why: `Lost by ${plural(s.target - 1 - s.score, 'run')}`};
  return s;
}

// What to tell the player about a shot. error is seconds early (+) or late (-) after the level's help.
export function judgeTiming(error, hit, TIMING) {
  if (error === null) return ''; const a = Math.abs(error); if (!hit) return error > 0 ? 'EARLY' : 'LATE';
  if (hit.edged) return 'EDGED'; if (a <= TIMING.perfect && hit.middle > .45) return 'PERFECT!'; if (a <= TIMING.good) return 'GOOD TIMING'; if (a <= TIMING.fair) return error > 0 ? 'EARLY' : 'LATE'; return 'MISTIMED';
}
