// The tournament: a round robin of four and a final. Plain data, so it can be saved between matches.
import {rate} from './rules.js';

export const DEPARTMENTS = [
  {name: 'Civil', kit: 'brick', players: ['Bikash', 'Sandesh', 'Prakash', 'Nabin', 'Milan']}, {name: 'Architecture', kit: 'key', players: ['Aayush', 'Rohan', 'Sagar', 'Pratik', 'Ishan']}, {name: 'Computer', kit: 'night', players: ['Suman', 'Anil', 'Kiran', 'Bibek', 'Ujjwal']},
  {name: 'Automobile', kit: 'red', players: ['Rajan', 'Deepak', 'Santosh', 'Hari', 'Binod']}, {name: 'Industrial', kit: 'whites', players: ['Gaurav', 'Niraj', 'Sushil', 'Manish', 'Arjun']},
];
export const ROLES = ['fast', null, 'swing', 'off', 'leg'];       // the second man keeps wicket
export const side = d => ({name: d.name, kit: d.kit, players: d.players.map((name, i) => ({name, style: ROLES[i]}))});
export const mySide = (name, kit) => side({name: 'Campus XI', kit, players: [name || 'You', 'Roshan', 'Dinesh', 'Sujan', 'Amrit']});
export const rival = (random = Math.random) => side(DEPARTMENTS[Math.floor(random() * DEPARTMENTS.length)]);

const ROUNDS = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]], PAR = {beginner: 6.5, intermediate: 8, expert: 9.3};
export function newCup({level = 'beginner', overs = 2, random = Math.random} = {}) { const pool = [...DEPARTMENTS]; const teams = ['Campus XI', ...[0, 1, 2].map(() => pool.splice(Math.floor(random() * pool.length), 1)[0].name)]; return {level, overs, teams, played: [], champion: null}; }
// Points, then net run rate. A side that is all out is counted as having used all its overs.
export function table(cup) {
  const rows = cup.teams.map((name, i) => ({i, name, played: 0, won: 0, tied: 0, points: 0, scored: 0, faced: 0, gave: 0, bowled: 0}));
  for (const g of cup.played) { if (g.final) continue; for (const [me, you] of [[0, 1], [1, 0]]) { const r = rows[g.teams[me]]; r.played++; if (g.winner === null) { r.tied++; r.points++; } else if (g.winner === g.teams[me]) { r.won++; r.points += 2; } r.scored += g.runs[me]; r.faced += g.balls[me]; r.gave += g.runs[you]; r.bowled += g.balls[you]; } }
  for (const r of rows) r.net = rate(r.scored, r.faced) - rate(r.gave, r.bowled); return rows.sort((a, b) => b.points - a.points || b.net - a.net || a.i - b.i);
}
// The player's next match, or null when it is over. Side 0 is the player's.
export function nextGame(cup) {
  if (cup.champion !== null) return null; const round = cup.played.filter(g => !g.final).length / 2;
  if (round < ROUNDS.length) return {round, final: false, against: ROUNDS[round][0][1]}; const [a, b] = table(cup); return a.i === 0 || b.i === 0 ? {round, final: true, against: a.i === 0 ? b.i : a.i} : null;
}
// A match nobody watches. Only its scores matter, for the table.
function elsewhere(cup, a, b, random) {
  const all = cup.overs * 6, score = () => Math.max(1, Math.round(cup.overs * PAR[cup.level] * (.55 + random() * .9))), first = score(), chase = score(), won = chase > first; return {teams: [a, b], runs: [first, won ? first + 1 + Math.floor(random() * 3) : chase], balls: [all, won ? Math.max(6, Math.round(all * (.7 + random() * .3))) : all], winner: chase === first ? null : won ? b : a, final: false};
}
// game: {runs: [mine, theirs], balls: [mine, theirs], won: true | false | null}. Plays the round's other match too.
export function report(cup, game, random = Math.random) {
  const next = nextGame(cup); if (!next) return cup; const row = {teams: [0, next.against], runs: game.runs, balls: game.balls, winner: game.won === null ? null : game.won ? 0 : next.against, final: next.final}, out = {...cup, played: [...cup.played, row]};
  // A final that stays level goes to whoever finished higher.
  if (next.final) return {...out, champion: row.winner ?? table(cup)[0].i};
  const [, [a, b]] = ROUNDS[next.round]; out.played.push(elsewhere(cup, a, b, random)); if (nextGame(out)) return out;
  const [x, y] = table(out), last = {...elsewhere(cup, x.i, y.i, random), final: true}; return {...out, played: [...out.played, last], champion: last.winner ?? x.i};       // the player missed the final
}
const whole = v => Number.isInteger(v) && v >= 0;
export const goodCup = c => !!c && Array.isArray(c.teams) && c.teams.length === 4 && c.teams.every((t, i) => i ? DEPARTMENTS.some(d => d.name === t) : typeof t === 'string') && ['beginner', 'intermediate', 'expert'].includes(c.level) && [1, 2, 5, 10].includes(c.overs) && (c.champion === null || whole(c.champion) && c.champion < 4) && Array.isArray(c.played) && c.played.length < 8 && c.played.every(g => g && [g.teams, g.runs, g.balls].every(p => Array.isArray(p) && p.length === 2 && p.every(whole)) && g.teams.every(t => t < 4) && (g.winner === null || whole(g.winner)));
