// What the commentator says after a ball. The phone's own voice reads it (sound.js), so there are no recordings to license.
const LINES = {
  six: ['That is six! {far} metres, over the front line.', '{batter} goes big. Six runs!', 'High, straight and gone. Six!', 'What a hit! {far} metres on that one.'], board: ['Off the backboard! Six runs.', 'Straight on to the board. That counts as six here.'],
  four: ['Four runs, all along the court.', 'Past the fielder and over the line for four.', 'Beautifully timed. Four!', '{batter} finds the gap. Four runs.'],
  bowled: ['Bowled him! {bowler} hits the stumps.', 'Through the gate, and the bails are off!'], caught: ['In the air, and taken! {batter} has to go.', 'Caught! {bowler} gets the wicket.'], onehand: ['One drop, one hand, and that is out under campus rules!'], lbw: ['Big shout, and the finger goes up. Leg before.'],
  runout: ['Direct hit, and he is short! Run out.', 'There was never a run there. Run out!'], stumped: ['Out of his ground, and stumped!'], hitwicket: ['Oh no, he has hit his own stumps!'], side: ['Over the roof. That is out on this court.'],
  dropped: ['Dropped! That was a chance.', 'Put down! {batter} gets another life.'], edged: ['Off the edge, and it falls safely.', 'A thick edge there.'], beaten: ['Beaten! That went just past the bat.', 'Good ball from {bowler}.'],
  runs2: ['They run hard and come back for two.', 'Good running, two more.'], runs3: ['Three runs! That is excellent running.'], wide: ['Down the side, wide ball.'], noball: ['No ball! Over the line.', 'He has overstepped. Free hit to come.'], fifty: ['That is fifty for {batter}! What an innings.'], perfect: ['Right out of the middle.', 'Lovely sound off the bat.'],
};
const last = {};
// d: the result as match.js reports it. Returns null for a ball that doesn't need a word.
export function lineFor(d, random = Math.random) {
  const one = d.how === 'caught' && d.why === 'One drop, one hand';
  const key = d.fifty ? 'fifty' : d.lost ? one ? 'onehand' : LINES[d.how] ? d.how : 'beaten' : d.extra === 'noball' ? 'noball' : d.six ? d.why === 'Off the backboard' ? 'board' : 'six' : d.runs === 4 ? 'four' : d.hit?.dropped ? 'dropped' : d.runs === 3 ? 'runs3' : d.runs === 2 ? 'runs2' : d.extra === 'wide' ? 'wide' : d.hit?.edged ? 'edged' : !d.hit && d.error !== null && random() < .5 ? 'beaten' : d.timing === 'PERFECT!' && random() < .5 ? 'perfect' : null;
  if (!key) return null; const list = LINES[key]; let i = Math.floor(random() * list.length); if (list.length > 1 && i === last[key]) i = (i + 1) % list.length; last[key] = i;
  return list[i].replace('{batter}', d.batter || 'The batter').replace('{bowler}', d.bowler || 'The bowler').replace('{far}', Math.round(d.hit?.distance || 0));
}
export const closing = game => game.result.winner === null ? 'The match is tied!' : `${game.result.why}. Well played, both sides.`;
