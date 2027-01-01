// The game modes, and the scoring of the ones that aren't a cricket match. Matches are scored in rules.js.
import {CAMPUS} from './rules.js';

export {overs, rate, needed} from './rules.js';
export const MODES = {
  quick: {name: 'Quick Match', kind: 'match', about: 'A full match, five a side. You bat one innings and bowl the other.'},
  cup: {name: 'Tournament', kind: 'match', about: 'Four departments, everyone plays everyone, then the top two meet in the final. It is saved after every match.'},
  match: {name: 'Run Chase', kind: 'match', about: 'You only bat. Chase the target before the overs or the wickets run out.'},
  custom: {name: 'Custom Match', kind: 'match', about: 'Set the overs, the rules, the field and the light yourself.'},
  six: {name: 'Six Challenge', kind: 'solo', about: 'Hit a six within six balls and you get six more. Hitting a backboard is six too. Miss a ball or leave it and you are out. So is a hit over the Library or H Block, except an edge.', rules: {...CAMPUS, wides: false}},
  time: {name: 'Time Challenge', kind: 'solo', about: 'Two minutes to score as many as you can. Getting out costs ten seconds.', rules: {...CAMPUS, wides: true}},
  practice: {name: 'Practice', kind: 'solo', about: 'Pick a delivery and bat as long as you like. Nothing counts against you.', rules: {...CAMPUS, wides: false}},
};
export const SECONDS = 120, COST = 10;       // the Time Challenge, and what a wicket costs
const PAR = {beginner: 7, intermediate: 9, expert: 11};       // runs an over a chase asks for: what the computer makes at that level (tools/simulate.mjs)
export const chaseTarget = (overs, level, random = Math.random) => Math.round(overs * PAR[level] + (random() - .3) * overs * 2) + 1;

export const newSolo = (mode = 'six', level = 'intermediate') => ({mode, level, score: 0, balls: 0, wickets: 0, fours: 0, sixes: 0, extras: 0, left: 6, seconds: mode === 'time' ? SECONDS : null, recent: [], timing: {perfect: 0, good: 0, poor: 0, missed: 0}, over: null});
// Adds one finished ball. result: {kind: runs | dot | wide | out, runs, why, how}
export function tally(was, result) {
  const s = {...was, timing: {...was.timing}}, {kind, runs} = result, lost = kind === 'out' || s.mode === 'six' && kind === 'dot' && !result.how;       // how is only set once the bat has touched the ball
  s.recent = [...was.recent, kind === 'wide' ? runs ? 'Wd' : '·' : lost ? 'W' : String(runs || '·')].slice(-12); s.score += runs;
  if (kind === 'wide' && runs) s.extras += runs;       // it doesn't use up a ball
  else { s.balls++; if (runs === 4) s.fours++; if (runs === 6) s.sixes++; if (lost) s.wickets++; }
  if (s.mode === 'time' && lost) s.seconds = Math.max(0, s.seconds - COST);
  if (s.mode === 'six') {
    s.left = runs === 6 ? 6 : kind === 'wide' ? s.left : s.left - 1;
    if (lost) s.over = {why: kind === 'dot' ? `${result.why}, dot ball` : result.why}; else if (!s.left) s.over = {why: 'Six balls without a six'};
  }
  return s;
}
// The clock of a Time Challenge. A ball already bowled is always played out, so this only ends it between balls.
export const tick = (s, dt, live) => { const seconds = Math.max(0, s.seconds - dt); return {...s, seconds, over: seconds || live ? s.over : {why: 'Time is up'}}; };

// What to tell the player about a shot. error is seconds early (+) or late (-) after the level's help.
export function judgeTiming(error, hit, TIMING) {
  if (error === null) return ''; const a = Math.abs(error); if (!hit) return error > 0 ? a > TIMING.fair ? 'VERY EARLY' : 'EARLY' : a > TIMING.fair ? 'VERY LATE' : 'LATE';
  if (hit.edged) return hit.side > 0 ? 'OUTSIDE EDGE' : 'INSIDE EDGE'; if (a <= TIMING.perfect && hit.middle > .45) return 'PERFECT!'; if (a <= TIMING.good) return 'GOOD TIMING'; if (a <= TIMING.fair) return error > 0 ? 'EARLY' : 'LATE'; return error > 0 ? 'VERY EARLY' : 'VERY LATE';
}
