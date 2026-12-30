// Limited-overs cricket. Plain data in, plain data out: a match is a list of innings and each finished ball is applied to the last one.
// Law numbers are the MCC Laws of Cricket (2017 Code). Free hits, bowler quotas and Super Overs follow the ICC T20 playing conditions.

export const STANDARD = {balls: 6, wide: 1, noBall: 1, freeHit: true, lbw: true, oneHand: false, roof: 'six', board: false, superOver: true};
export const CAMPUS = {...STANDARD, lbw: false, oneHand: true, roof: 'out', board: true};       // how it is played on this court
export const RULES = {campus: {name: 'Campus rules', rules: CAMPUS, about: 'No LBW. One drop, one hand is out. Over the Library or H Block is out, unless edged. Hitting a backboard is six.'}, standard: {name: 'Standard rules', rules: STANDARD, about: 'LBW is on. A catch counts only on the full. A hit over a roof is six. The backboards are part of the field.'}};

// How each wicket is written on the scorecard, and whether the bowler gets it (Laws 32 to 40).
export const WICKETS = {bowled: ['b', true], caught: ['c', true], lbw: ['lbw b', true], stumped: ['st', true], hitwicket: ['hit wicket b', true], side: ['over the roof b', true], runout: ['run out', false], hittwice: ['hit the ball twice', false], obstructing: ['obstructing the field', false], timedout: ['timed out', false]};
const NO_BALL = ['runout', 'hittwice', 'obstructing'], WIDE = ['runout', 'stumped', 'hitwicket', 'obstructing'];       // Laws 21.18 and 22.9
export const allowed = (how, {noball, wide, free} = {}) => how in WICKETS && how !== 'timedout' && (noball || free ? NO_BALL.includes(how) : wide ? WIDE.includes(how) : true);

const batter = name => ({name, runs: 0, balls: 0, fours: 0, sixes: 0, out: '', how: ''}), plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const overs = (balls, per = 6) => `${Math.floor(balls / per)}.${balls % per}`;
export const rate = (runs, balls) => balls ? runs / balls * 6 : 0;
export const strike = b => b.balls ? b.runs / b.balls * 100 : 0;
export const needed = s => ({runs: Math.max(0, s.target - s.score), balls: s.overs * s.rules.balls - s.balls});
export const extras = s => Object.values(s.extras).reduce((a, b) => a + b, 0);

// team: {name, players: [{name, style}]}. wickets: how many may fall, normally one fewer than the players.
export function newInnings(batting, bowling, {rules = STANDARD, overs: count = 2, target = null, wickets, quota} = {}) {
  const field = bowling.players.map(p => ({name: p.name, style: p.style, balls: 0, runs: 0, wickets: 0, wides: 0, noBalls: 0, maidens: 0}));
  return {mode: 'match', side: batting.name, against: bowling.name, rules, overs: count, target, limit: Math.min(wickets ?? 99, batting.players.length - 1), quota: quota ?? Math.max(1, Math.ceil(count / Math.max(1, field.filter(p => p.style).length))),
    score: 0, balls: 0, wickets: 0, fours: 0, sixes: 0, extras: {wide: 0, noBall: 0, bye: 0, legBye: 0, penalty: 0}, given: 0, order: batting.players.map(p => p.name), batters: batting.players.slice(0, 2).map(p => batter(p.name)), striker: 0, other: 1, bowlers: field, bowler: null, last: null, conceded: 0, freeHit: false, recent: [], fall: [], timing: {perfect: 0, good: 0, poor: 0, missed: 0}, over: null};
}
const copy = s => ({...s, extras: {...s.extras}, batters: s.batters.map(b => ({...b})), bowlers: s.bowlers.map(b => ({...b})), recent: [...s.recent], fall: [...s.fall], timing: {...s.timing}});

// Law 17.6 to 17.8: nobody bowls two overs in a row, and a limited match gives everyone a quota.
export const canBowl = (s, i) => !!s.bowlers[i]?.style && i !== s.last && s.bowlers[i].balls < s.quota * s.rules.balls;
export function changeBowler(was, i) {
  if (was.bowler !== null) throw new Error('The over is not finished'); if (!canBowl(was, i)) throw new Error(`${was.bowlers[i]?.name} can't bowl this over`);
  return {...copy(was), bowler: i, conceded: 0};
}

// ball: runs (run or boundary, without the penalty for a wide or no-ball), from ('bat' | 'bye' | 'legBye'), boundary, wide, noball,
// ran (times the batters crossed, when that differs from runs), out: {how, who: 'striker' | 'other', end: 'near' | 'far', by}
export function apply(was, ball) {
  if (was.over) return was; if (was.bowler === null) throw new Error('No bowler chosen');
  const s = copy(was), R = s.rules, me = s.batters[s.striker], b = s.bowlers[s.bowler], wide = !!ball.wide && !ball.noball, noball = !!ball.noball, legal = !wide && !noball;       // a no-ball outranks a wide, Law 22.7
  const out = ball.out && allowed(ball.out.how, {noball, wide, free: was.freeHit}) ? ball.out : null, runOut = out && !WICKETS[out.how][1];
  let runs = out && !runOut ? 0 : ball.runs || 0; const extra = wide ? R.wide : noball ? R.noBall : 0;
  if (s.target && !ball.boundary) runs = Math.max(0, Math.min(runs, s.target - s.score - extra));       // the match ends with the winning run, Law 16.6
  const bat = !wide && (ball.from || 'bat') === 'bat';
  if (wide) { s.extras.wide += extra + runs; b.wides += extra + runs; } else { s.extras.noBall += extra; if (noball) b.noBalls++; if (!bat) s.extras[ball.from] += runs; }
  const charged = wide ? extra + runs : extra + (bat ? runs : 0); b.runs += charged; s.conceded += charged; s.score += extra + runs;
  if (!wide) { me.balls++; if (bat) { me.runs += runs; if (ball.boundary && runs === 4) { me.fours++; s.fours++; } if (ball.boundary && runs === 6) { me.sixes++; s.sixes++; } } }       // a no-ball is a ball faced
  if (legal) { s.balls++; b.balls++; }
  s.recent.push(out ? 'W' : wide ? runs ? `${runs + extra}wd` : 'Wd' : noball ? runs ? `${runs}nb` : 'Nb' : runs && !bat ? `${runs}${ball.from === 'bye' ? 'b' : 'lb'}` : String(runs || '·')); s.recent = s.recent.slice(-12);
  if (!out) { if ((ball.ran ?? (ball.boundary ? 0 : runs)) % 2) [s.striker, s.other] = [s.other, s.striker]; }
  else {
    const gone = out.who === 'other' ? s.other : s.striker, stays = gone === s.striker ? s.other : s.striker, [short, credit] = WICKETS[out.how];
    s.wickets++; if (credit) b.wickets++; Object.assign(s.batters[gone], {how: out.how, out: `${short}${out.by && !(out.how === 'caught' && out.by === b.name) ? ` ${out.by}` : ''}${out.how === 'caught' && out.by === b.name ? ` & b ${b.name}` : credit ? `${short.endsWith('b') ? '' : ' b'} ${b.name}` : ''}`}); s.fall.push({score: s.score, balls: s.balls, name: s.batters[gone].name});
    if (s.wickets < s.limit) {
      s.batters.push(batter(s.order[s.batters.length])); const fresh = s.batters.length - 1;
      // Law 18.11: whoever comes in faces next, unless it was a run out, where he takes the end that was broken.
      [s.striker, s.other] = runOut && out.end === 'far' ? [stays, fresh] : [fresh, stays];
    }
  }
  s.freeHit = R.freeHit && (noball || was.freeHit && wide);
  return close(s, legal);
}
function close(s, legal) {
  const per = s.rules.balls;
  if (legal && s.balls % per === 0) { const b = s.bowlers[s.bowler]; if (!s.conceded) b.maidens++; [s.striker, s.other] = [s.other, s.striker]; s.last = s.bowler; s.bowler = null; }
  if (s.target && s.score >= s.target) s.over = {how: 'target', why: 'Target reached'}; else if (s.wickets >= s.limit) s.over = {how: 'allout', why: 'All out'}; else if (s.balls >= s.overs * per) s.over = {how: 'overs', why: 'Overs finished'};
  return s;
}
// Law 40: a new batter who isn't ready in time. No ball is bowled and nobody is credited.
export function timedOut(was) {
  if (was.over || !was.wickets) return was; const s = copy(was), i = s.batters[s.striker].balls ? s.other : s.striker, me = s.batters[i]; if (me.balls || me.runs) return was;
  s.wickets++; me.how = 'timedout'; me.out = WICKETS.timedout[0]; s.fall.push({score: s.score, balls: s.balls, name: me.name});
  if (s.wickets < s.limit) { s.batters.push(batter(s.order[s.batters.length])); if (i === s.striker) s.striker = s.batters.length - 1; else s.other = s.batters.length - 1; } return close(s, false);
}
// Law 41: five penalty runs, to the side batting or the side in the field.
export function penalty(was, toBatting = true) { const s = copy(was); if (!toBatting) { s.given += 5; if (s.target) s.target += 5; return s; } s.extras.penalty += 5; s.score += 5; return close(s, false); }

// ---- A whole match ----
// first: which team bats first. target: skip the first innings and chase this.
export function newMatch(teams, {rules = STANDARD, overs: count = 2, first = 0, target = null} = {}) {
  return {teams, rules, overs: count, first, supers: 0, innings: [newInnings(teams[first], teams[1 - first], {rules, overs: count, target})], batting: [first], result: null};
}
export const current = m => m.innings[m.innings.length - 1];
export const replace = (m, s) => ({...m, innings: [...m.innings.slice(0, -1), s]});
// Call when the innings is over. Gives the next innings, a Super Over, or the result.
export function advance(m) {
  const s = current(m), side = m.batting[m.batting.length - 1], other = 1 - side, start = (team, options) => ({...m, supers: options.supers ?? m.supers, innings: [...m.innings, newInnings(m.teams[team], m.teams[1 - team], {rules: m.rules, ...options})], batting: [...m.batting, team]});
  if (!s.over || m.result) return m; const extra = m.supers > 0, size = extra ? {overs: 1, wickets: 2, quota: 1} : {overs: m.overs};
  if (!s.target) return start(other, {...size, target: s.score + s.given + 1});
  const name = i => m.teams[i].name, end = (winner, why) => ({...m, result: {winner, why}});
  if (s.score >= s.target) return end(side, extra ? `${name(side)} won the Super Over` : `${name(side)} won by ${plural(s.limit - s.wickets, 'wicket')}`);
  if (s.score < s.target - 1) return end(other, extra ? `${name(other)} won the Super Over` : `${name(other)} won by ${plural(s.target - 1 - s.score, 'run')}`);
  if (!m.rules.superOver || m.innings.length === 1) return end(null, 'Match tied');
  return start(side, {overs: 1, wickets: 2, quota: 1, supers: m.supers + 1});       // whoever batted second bats first in the Super Over
}
