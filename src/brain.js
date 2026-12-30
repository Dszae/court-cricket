// How the computer plays: what its batters try, which bowler it calls on, and what he bowls.
import {LEVELS, STYLES, SWING} from './config.js';
import {canBowl, needed, rate} from './rules.js';
import {clamp, forecast, planShot} from './physics.js';

// The same start gives the same game, so a replay repeats the ball exactly.
export const seeded = seed => { let s = Math.floor(seed) % 2147483646 + 1; return () => (s = s * 16807 % 2147483647) / 2147483647; };
export const bell = random => (random() + random() + random() - 1.5) * 2;       // close to a normal curve with a spread of 1

// How hard he goes, 0 to 1: more with wickets in hand, few balls left, or a rate to chase.
export function daring(s, level) {
  const balls = s.overs * s.rules.balls - s.balls, spare = (s.limit - s.wickets) / s.limit, late = 1 - balls / (s.overs * s.rules.balls), want = s.target ? rate(needed(s).runs, balls) : 9;
  return clamp(level.bat.daring * .55 + spare * .2 + late * .25 + (want - 9) * .045 + (s.freeHit ? .4 : 0) - .1, .05, 1);
}
// seen: the pace of the last few balls. A change of pace is harder to time than the same ball again.
// Returns null to leave it, or the shot and the moment to start it.
export function chooseShot(thrown, {level = LEVELS.intermediate, go = .5, men = [], seen = [], random = Math.random} = {}) {
  const end = forecast(thrown.ball, 0).at, [x, y] = end, at = forecast(thrown.ball, -1.5).at, mind = random(), usual = seen.length ? seen.reduce((a, b) => a + b, 0) / seen.length : thrown.pace;
  if (Math.abs(x) > .8 || y > 1.85) { if (random() < level.bat.read) return null; } else if (x > .32 && go < .6 && mind < level.bat.read * .35) return null;
  const threat = Math.abs(x) < .2 && y < .75, yorker = at[1] < .16, turns = Math.abs(thrown.spin) > 100;
  const surprise = Math.min(1, Math.abs(thrown.pace - usual) / 6), sd = level.bat.spread * (1 + surprise * .7 * (1.3 - level.bat.read) + (turns ? .2 : 0) + Math.abs(thrown.swing || 0) * .3 + Math.max(0, thrown.pace - 24) * .03), error = bell(random) * sd, fooled = random() < (1 - level.bat.read) * .12 + (turns ? .07 : .03) ? 3.2 : 1, off = [bell(random) * fooled * level.bat.line * (1 + (turns ? .5 : 0) + Math.abs(thrown.swing || 0) * .6), bell(random) * level.bat.line * .8];
  let shot;
  if (yorker && threat && mind > go * .8 || threat && mind > .55 + go * .6) shot = {defend: true, off: off.map(v => v * .7)};
  else {
    // Of a few ideas he takes the one furthest from a fielder, if he reads the game well.
    const square = y > .8 && Math.abs(x) > .12, ideas = Array.from({length: 4}, () => { const side = x > .05 ? 1 : random() < .5 ? -1 : 1; return square && random() < .5 ? (x > .1 ? 1 : -1) * (.95 + random() * .35) : side * random() * .5; });
    const room = a => Math.min(9, ...men.map(m => { const way = Math.atan2(m.p[0], -(m.p[1] + 1.5)); return m.p[1] > 0 ? 9 : Math.abs(way - a) * 6; })); const best = random() < level.bat.read ? ideas.reduce((a, b) => room(b) > room(a) ? b : a) : ideas[0];
    // The boundary is straight, so a big hit goes there. Along the ground he looks for the gap.
    const loft = random() < .12 + go * .72; shot = {aim: loft && !(square && random() < .5) ? bell(random) * .13 : best, loft, power: .82 + random() * .18, off};
  }
  const charge = !shot.defend && thrown.pace < 19 && random() < go * .22, plan = planShot(thrown.ball, {...shot, charge}, level); return {shot, charge, at: plan.t - SWING.lead + error * (shot.defend ? .8 : 1)};
}

// The next bowler: someone allowed to bowl, the best figures first, but never leaving more overs than the others can bowl.
export function chooseBowler(s, random = Math.random) {
  const per = s.rules.balls, can = s.bowlers.map((b, i) => i).filter(i => canBowl(s, i)); if (!can.length) return null;
  const score = i => { const b = s.bowlers[i]; return (s.quota - b.balls / per) * 3 + b.wickets * .8 - (b.balls ? rate(b.runs, b.balls) - 9 : 0) * .12 + random(); }; return can.reduce((a, b) => score(b) > score(a) ? b : a);
}
// What he bowls: his own deliveries, held back to what this level allows. A no-ball is a big step over the line.
export function chooseBall(style, level, random = Math.random) {
  const mix = Object.fromEntries(Object.entries(STYLES[style].mix).filter(([k]) => level === LEVELS.expert || level.mix[k] || !['googly', 'slider', 'legcutter', 'yorker', 'bouncer', 'fast'].includes(k))); return {mix, noball: random() < .012 * level.scatter, wild: random() < .07 * level.scatter ? 9 / level.scatter : 1};
}
