// Stumps and bails as rigid rods: a blow sets them moving and turning, gravity and the ground do the rest. No screen code here, so Node can test it.
import {AIR, BAIL, COURT, STUMPS} from './config.js';
import {add, cross, dot, scale, size} from './physics.js';

const STEP = 1 / 240, BOUNCE = .35, GRIP = .5, FENCE = 5.2;       // wood on a mat over concrete. FENCE: the netting behind the batter
// How a glove and a bat take the bails off: [which stump, how high, how hard in newton seconds].
export const GLOVE = [[1, .69, .2]], BLADE_ON = [[1, .5, .9]];
export const blow = (list, way) => list.map(([i, y, hard]) => ({i, y, push: [0, 0, hard * way]}));

const rod = ({mass, length, radius}) => ({mass, half: length / 2, radius, across: mass * (length * length / 12 + radius * radius / 4), along: mass * radius * radius / 2});
const KIND = {stump: rod({...STUMPS, length: STUMPS.height}), bail: rod(BAIL)};
// A turning push divided by how hard the rod is to turn, which depends on the axis.
const eased = (o, t) => { const k = dot(t, o.u); return add(scale(t, 1 / o.kind.across), o.u, k / o.kind.along - k / o.kind.across); };
const shove = (o, arm, push) => { o.v = add(o.v, push, 1 / o.kind.mass); o.w = add(o.w, eased(o, cross(arm, push))); };
const speedAt = (o, arm) => add(o.v, cross(o.w, arm));
const give = (o, arm, dir) => 1 / o.kind.mass + dot(cross(eased(o, cross(arm, dir)), arm), dir);       // speed gained along dir for each unit of push

export class Timber {
  constructor() {
    this.parts = [];
    for (const [end, z] of [0, -COURT.pitch].entries()) {
      for (let i = 0; i < 3; i++) this.parts.push({kind: KIND.stump, end, i, home: [(i - 1) * STUMPS.gap, STUMPS.height / 2, z], lie: [0, 1, 0]});
      for (let i = 0; i < 2; i++) this.parts.push({kind: KIND.bail, end, i, home: [(i - .5) * STUMPS.gap, STUMPS.height + .009, z], lie: [1, 0, 0]});
    }
    this.reset();
  }
  reset() { this.spare = 0; this.moving = false; for (const o of this.parts) { o.p = [...o.home]; o.u = [...o.lie]; o.v = [0, 0, 0]; o.w = [0, 0, 0]; o.free = o.still = false; } }
  // hits: what knock() in physics.js returns. None at all means the ball only brushed the bails.
  strike(end, hits) {
    for (const o of this.parts) {
      if (o.end !== end || o.free) continue;
      if (o.kind === KIND.stump) {
        const hit = hits.find(h => h.i === o.i); if (!hit || size(hit.push) < STUMPS.hold * .4) continue;
        shove(o, [0, hit.y - STUMPS.height / 2, 0], hit.push); o.free = true;
        const foot = [0, -STUMPS.height / 2, 0], slip = speedAt(o, foot), fast = size(slip); if (fast > 1e-6) { const dir = scale(slip, -1 / fast); shove(o, foot, scale(dir, Math.min(STUMPS.hold, fast / give(o, foot, dir)))); }       // the base holds the foot until the blow is too much for it
      } else {
        const under = hits.find(h => h.i === o.i || h.i === o.i + 1); if (hits.length && !under) continue;       // a bail stays put while both its stumps do
        const hard = under ? size(under.push) : .6, side = under && under.i === o.i ? -1 : 1, way = under ? Math.sign(under.push[2]) || 1 : 1; o.free = true;
        o.v = [side * -.25, .9 + Math.min(2.1, hard * .5) * (o.i ? 1 : .85), under ? under.push[2] * .35 : way]; o.w = [way * (5 + hard * 3), side * 2.5, side * (4 + hard * 2)];       // the head of the stump tips under one end of it and flicks it up
      }
      this.moving = true;
    }
  }
  update(dt) { if (!this.moving) return false; this.spare += Math.min(dt, .1); while (this.spare >= STEP) { this.spare -= STEP; this.step(); } return true; }
  step() {
    this.moving = false;
    for (const o of this.parts) {
      if (!o.free || o.still) continue; this.moving = true; const {half, radius} = o.kind;
      o.v[1] -= AIR.gravity * STEP; o.p = add(o.p, o.v, STEP); const u = add(o.u, cross(o.w, o.u), STEP); o.u = scale(u, 1 / size(u));
      let deep = 0, down = 0;
      for (const s of [-1, 1]) {
        const low = o.p[1] + o.u[1] * s * half - radius; if (low > .001) continue; down++; deep = Math.max(deep, -low);
        const arm = add(scale(o.u, s * half), [0, -radius, 0]), touch = speedAt(o, arm); if (touch[1] >= 0) continue;
        const up = [0, 1, 0], push = -(1 + (touch[1] < -.5 ? BOUNCE : 0)) * touch[1] / give(o, arm, up); shove(o, arm, scale(up, push));
        const slip = speedAt(o, arm); slip[1] = 0; const fast = size(slip); if (fast > 1e-5) { const dir = scale(slip, -1 / fast); shove(o, arm, scale(dir, Math.min(GRIP * push, fast / give(o, arm, dir)))); }
      }
      o.p[1] += deep; if (o.p[2] > FENCE && o.v[2] > 0) o.v[2] *= -.25;
      if (down === 2) { const k = Math.exp(-STEP * 3); o.v[0] *= k; o.v[2] *= k; o.w = scale(o.w, k); if (size(o.v) + size(o.w) * half < .12) o.still = true; }       // lying flat, it rolls to a stop
    }
  }
}
