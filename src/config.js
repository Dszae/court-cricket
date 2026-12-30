// Every number that shapes how the game feels, in metres, seconds and kilograms.
export const COURT = {pitch: 20.12, crease: 1.22, front: 22.56, side: 6.4};       // front and side are the court's painted lines
export const BLOCKS = [{name: 'the Library', x: [-20.1, -14.5], z: [-20, 3]}, {name: 'H Block', x: [13.6, 26.1], z: [-18.3, -3.1]}];       // a hit over either roof is out
export const BALL = {mass: .16, radius: .036, drag: .42};
export const STUMPS = {height: .711, half: .114};
export const BLADE = {top: .16, length: .56, half: .054, thick: .024, sweet: .53};       // along the bat, measured from the hands
export const AIR = {gravity: 9.81, density: 1.2};
export const SURFACES = {mat: {bounce: .72, fade: .007, grip: .3}, concrete: {bounce: .68, fade: .012, grip: .28}, rolling: 1.7};
export const SWING = {lead: .16, follow: .34};       // from the swipe to the ball, and through to the finish

// Bowling gets harder by getting smarter and tidier, not only faster. assist forgives timing: 1 is none.
export const LEVELS = {
  beginner: {name: 'Beginner', pace: .88, scatter: 1.5, assist: .5, field: {react: .5, speed: 4.6, hands: .55}, mix: {good: 5, full: 4, slower: 2, medium: 4}},
  intermediate: {name: 'Intermediate', pace: 1, scatter: 1, assist: .75, field: {react: .36, speed: 5.4, hands: .75}, mix: {good: 4, full: 2, outswing: 2, inswing: 2, short: 1.5, slower: 1.5, yorker: 1, offbreak: 1, toss: .6}},
  expert: {name: 'Expert', pace: 1.1, scatter: .55, assist: 1, field: {react: .27, speed: 6, hands: .9}, mix: {good: 3, outswing: 2, inswing: 2, short: 1.5, bouncer: 1, slower: 2, yorker: 2.5, offbreak: 1.5, legbreak: 1.5, cutter: 1.5}},
};
// pace in m/s, length from the stumps to the bounce, line at the stumps (+ is off), swing sideways force, spin in rad/s (+ turns in from the off side)
export const DELIVERIES = {
  good: {name: 'Good length', pace: [23, 26], length: [5.2, 7], line: [-.05, .22]},
  medium: {name: 'Medium pace', pace: [19, 21.5], length: [4.4, 6.4], line: [-.05, .2]},
  full: {name: 'Full ball', pace: [22.5, 26], length: [2.6, 4], line: [-.08, .2]},
  yorker: {name: 'Yorker', pace: [24, 27], length: [.9, 1.7], line: [-.08, .12]},
  toss: {name: 'Full toss', pace: [19, 23], height: [.45, .95], line: [-.1, .25]},
  short: {name: 'Short ball', pace: [23.5, 26], length: [7, 8], line: [0, .28]},
  bouncer: {name: 'Bouncer', pace: [25, 27.5], length: [8.2, 9.4], line: [-.12, .12]},
  outswing: {name: 'Outswinger', pace: [22, 24.5], length: [3.8, 5.8], line: [.02, .28], swing: .6},
  inswing: {name: 'Inswinger', pace: [22, 24.5], length: [3.8, 5.8], line: [-.12, .14], swing: -.6},
  cutter: {name: 'Off cutter', pace: [19, 22], length: [4.8, 6.6], line: [.02, .26], spin: 90},
  offbreak: {name: 'Off break', pace: [14.5, 16.5], length: [3.4, 5], line: [-.02, .24], spin: 170},
  legbreak: {name: 'Leg break', pace: [14, 16], length: [3.4, 5], line: [.0, .3], spin: -170},
  slower: {name: 'Slower ball', pace: [15.5, 18], length: [3.6, 5.6], line: [-.05, .2]},
};
export const TIMING = {perfect: .018, good: .042, fair: .085};       // seconds off the ideal moment
export const ONE_HAND = .12;       // how often he holds a one-handed catch after one bounce, which is out
export const RUN = {single: 2.75, release: .7, throwing: 24, most: 3};       // how long a run takes, and how fast the ball comes back
