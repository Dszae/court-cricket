// Every number that shapes how the game feels, in metres, seconds and kilograms.
export const COURT = {pitch: 20.12, crease: 1.22, front: 22.56, side: 6.4, rope: 6.7, net: 8.8};       // front and side are the court's painted lines, rope is how far the scoring line goes to each side, net is where the side nets stand
export const PADS = {z: 22.64, high: .24, gate: [.05, 1.15]};       // foam along the front, white and green where it scores and red in the corners, where it doesn't. The gap lets the bowler run in
export const BLOCKS = [{name: 'the Library', x: [-20.1, -14.5], z: [-20, 3]}, {name: 'H Block', x: [13.6, 26.1], z: [-18.3, -3.1]}];       // a hit over either roof is out
export const BALL = {mass: .16, radius: .036, drag: .42};
export const STUMPS = {height: .711, half: .114, radius: .0178, gap: .096, mass: .45, hold: .6};       // hold: the blow, in newton seconds, that pulls a stump out of its base
export const BAIL = {length: .11, radius: .0075, mass: .012};
export const UMPIRE = {x: -.45, z: -22, r: .2, top: 1.75};
export const BLADE = {top: .16, length: .56, half: .054, thick: .024, sweet: .53};       // along the bat, measured from the hands
export const AIR = {gravity: 9.81, density: 1.2};
export const SURFACES = {mat: {bounce: .72, fade: .007, grip: .3}, concrete: {bounce: .68, fade: .012, grip: .28}, rolling: 1.7};
export const STRENGTH = {loft: .76, ground: .68};       // how hard the bat swings. Much more loft and a mistimed hit clears the line too, so there is no reason to play anything else
export const SWING = {lead: .16, follow: .34};       // from the swipe to the ball, and through to the finish

// Bowling gets harder by getting smarter and tidier, not only faster. assist forgives timing: 1 is none.
export const LEVELS = {
  beginner: {name: 'Beginner', pace: .88, scatter: 1.5, assist: .5, field: {react: .5, speed: 4.6, hands: .55}, mix: {good: 5, full: 4, slower: 2, medium: 4}, bat: {spread: .05, line: .038, daring: .45, read: .4}},
  intermediate: {name: 'Intermediate', pace: 1, scatter: 1, assist: .75, field: {react: .36, speed: 5.4, hands: .75}, mix: {good: 4, full: 2, outswing: 2, inswing: 2, short: 1.5, slower: 1.5, yorker: 1, offbreak: 1, toss: .6}, bat: {spread: .035, line: .026, daring: .62, read: .7}},
  expert: {name: 'Expert', pace: 1.1, scatter: .55, assist: 1, field: {react: .27, speed: 6, hands: .9}, mix: {good: 3, outswing: 2, inswing: 2, short: 1.5, bouncer: 1, slower: 2, yorker: 2.5, offbreak: 1.5, legbreak: 1.5, cutter: 1.5, googly: 1, topspin: .8, slider: .6, legcutter: 1}, bat: {spread: .024, line: .018, daring: .8, read: .9}},
};
// pace in m/s, length from the stumps to the bounce, line at the stumps (+ is off), swing sideways force, seam sideways kick off the pitch in m/s,
// spin in rad/s (+ turns in from the off side), top: forward spin, which dips and climbs, or backward (-), which floats and skids
export const DELIVERIES = {
  good: {name: 'Good length', pace: [23, 26], length: [5.2, 7], line: [-.05, .22], seam: .45},
  fast: {name: 'Fast ball', pace: [26.5, 29], length: [5, 6.8], line: [-.05, .2], seam: .3},
  medium: {name: 'Medium pace', pace: [19, 21.5], length: [4.4, 6.4], line: [-.05, .2], seam: .35},
  full: {name: 'Full ball', pace: [22.5, 26], length: [2.6, 4], line: [-.08, .2]},
  yorker: {name: 'Yorker', pace: [24, 27], length: [.9, 1.7], line: [-.08, .12]},
  toss: {name: 'Full toss', pace: [19, 23], height: [.45, .95], line: [-.1, .25]},
  short: {name: 'Short ball', pace: [23.5, 26], length: [7, 8], line: [0, .28]},
  bouncer: {name: 'Bouncer', pace: [25, 27.5], length: [8.2, 9.4], line: [-.12, .12]},
  outswing: {name: 'Outswinger', pace: [22, 24.5], length: [3.8, 5.8], line: [.02, .28], swing: .6},
  inswing: {name: 'Inswinger', pace: [22, 24.5], length: [3.8, 5.8], line: [-.12, .14], swing: -.6},
  cutter: {name: 'Off cutter', pace: [19, 22], length: [4.8, 6.6], line: [.02, .26], spin: 90},
  legcutter: {name: 'Leg cutter', pace: [19, 22], length: [4.8, 6.6], line: [-.04, .22], spin: -90},
  offbreak: {name: 'Off break', pace: [14.5, 16.5], length: [3.4, 5], line: [-.02, .24], spin: 170},
  legbreak: {name: 'Leg break', pace: [14, 16], length: [3.4, 5], line: [.0, .3], spin: -170},
  googly: {name: 'Googly', pace: [14, 16], length: [3.4, 4.8], line: [-.08, .2], spin: 150, top: 40},
  topspin: {name: 'Top spinner', pace: [14.5, 16.5], length: [3.6, 5], line: [-.05, .18], top: 230},
  slider: {name: 'Slider', pace: [16, 18], length: [3.4, 4.8], line: [-.06, .14], top: -230},
  slower: {name: 'Slower ball', pace: [15.5, 18], length: [3.6, 5.6], line: [-.05, .2]},
};
// What each kind of bowler has, and how often he bowls it.
export const STYLES = {
  fast: {name: 'Fast', mix: {fast: 4, good: 3, short: 2, bouncer: 1, full: 2, yorker: 1.5, slower: 1, toss: .3}}, swing: {name: 'Swing', mix: {outswing: 4, inswing: 3, good: 2, full: 1.5, yorker: 1, slower: 1, medium: 1}},
  medium: {name: 'Medium', mix: {medium: 4, cutter: 2, legcutter: 1.5, slower: 2, full: 1, yorker: .8, short: .8}}, off: {name: 'Off spin', mix: {offbreak: 5, topspin: 1.2, slider: 1.2, toss: .3}}, leg: {name: 'Leg spin', mix: {legbreak: 5, googly: 1.6, topspin: 1.2, slider: 1, toss: .4}},
};
export const TIMING = {perfect: .018, good: .042, fair: .085};       // seconds off the ideal moment
export const ONE_HAND = .12;       // how often he holds a one-handed catch after one bounce, which is out
// Running and throwing in a full match. ground: how far past the crease line a stretched bat still counts.
export const BETWEEN = {speed: 7, push: 9, turn: .22, ground: .7, start: .2, backing: 2.2, pickup: .62, margin: .15, stump: .28, recover: .85};
export const RUN = {single: 2.75, release: .7, throwing: 24, most: 3};       // how long a run takes, and how fast the ball comes back

// pixels: across the short side of the screen. sun and shade: sizes of the shadow pictures of the campus and of what moves on the court. glow: bloom.
export const QUALITY = {
  low: {leaves: .4, pixels: 540, msaa: 0, sun: 1024, shade: 512, sharp: 2}, medium: {leaves: .65, pixels: 720, msaa: 2, sun: 2048, shade: 1024, sharp: 4, relief: true},
  high: {leaves: 1, pixels: 1080, msaa: 4, sun: 2048, shade: 2048, sharp: 8, glow: true, relief: true, soft: true, cloth: true}, ultra: {leaves: 1, pixels: 1440, msaa: 4, sun: 4096, shade: 2048, sharp: 16, glow: true, relief: true, soft: true, cloth: true, rich: true},
};
