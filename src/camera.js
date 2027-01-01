// Where the match is seen from. Every shot is a place to stand, a point to look at and a lens; the camera glides between them and cuts when the scene changes.
import * as THREE from 'three';
import {V, clamp, lerp, ease} from './rig.js';

const TOUR = [[6.5, 6.4, -23], [7.2, 4.6, -12], [3.4, 3.2, -4.6], [.46, 2.6, 3.9]], AIMS = [[-7, 2.2, -8], [-5, 1.6, -6], [-1, 1.2, -4], [0, .9, -9]];       // the walk round the court before a match
export const TOUR_TIME = 5.4;
export class Director {
  constructor() { this.camera = new THREE.PerspectiveCamera(42, 1, .3, 260); this.eye = new THREE.Vector3(); this.look = new THREE.Vector3(); this.aim = new THREE.Vector3(); this.speed = new Float64Array(7); this.fov = 42; this.high = false; this.shaky = true; this.shake = 0; this.cut = true; this.scene = ''; this.focus = 0; }
  size(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  bump(force) { if (this.shaky) this.shake = Math.min(1, force); }
  // m: the match. It is read, never changed.
  update(dt, m) {
    const d = m.delivery, hit = d?.hit, tall = this.camera.aspect < 1, narrow = clamp(1.6 - this.camera.aspect, 0, 1), team = m.fielder?.team ? m.fielder : null; let eye, look, fov, pace = 5;
    // The moment after the ball has its own places to stand: behind the stumps, out by the rope, or low with the ball going over.
    const since = m.now - m.done, near = m.phase === 'result' && !!m.star && since > m.star.after, ball = d?.ball.p, scene = near ? 'star' : m.up ? 'six' : m.phase !== 'result' || !d ? '' : m.fell && m.how === 'bowled' && since > .25 ? 'wicket' : m.sign === 'four' && since > .1 ? 'rope' : m.sign === 'six' || this.scene === 'six' ? 'six' : '';
    if (scene !== this.scene) { this.scene = scene; this.cut = true; this.from = m.now; this.side = ball ? clamp(ball[0], -5, 5) : 0; const clear = x => !team?.men.some(f => Math.hypot(f.p[0] - x, f.p[1] - .4) < 2.3); this.stand = clear(2.3) || !clear(-2.6) ? 2.3 : -2.6; } this.focus = 0;
    if (m.phase === 'menu' || m.phase === 'over') { const a = m.now * .07; eye = V(2.9 + Math.sin(a) * .4, 1.55, -4.0 + Math.cos(a) * .3); look = V(-.35, tall ? .62 : .95, -1.0); fov = tall ? 50 : 34; }
    else if (m.phase === 'break' || m.phase === 'choose') { const a = m.now * .06; eye = V(5.6 + Math.sin(a), 5.2, -20.5 + Math.cos(a)); look = V(-2.5, 1.2, -6); fov = tall ? 62 : 46; }
    else if (m.phase === 'intro') { const t = clamp((m.now - m.done) / TOUR_TIME, 0, .999) * 3, i = Math.floor(t), k = ease(t - i), at = list => V(lerp(list[i][0], list[i + 1][0], k), lerp(list[i][1], list[i + 1][1], k), lerp(list[i][2], list[i + 1][2], k)); eye = at(TOUR); look = at(AIMS); fov = tall ? 58 : 44; pace = 3; }
    else if (m.phase === 'aim') { eye = V(0, 6.8, -14.6); look = V(0, 0, -4.4); fov = tall ? 50 : 40; }
    else if (near) { const s = m.star.at(), a = s.face + .35 + (m.now - m.done) * .12, far = tall ? 3 : 2.6; eye = V(clamp(s.x + Math.sin(a) * far, -7.6, 7.4), 1.62, s.z + Math.cos(a) * far); look = V(s.x, tall ? 1.25 : 1.4, s.z); fov = (tall ? 52 : 36) - Math.min(4, (since - m.star.after) * 2); this.focus = 1; }
    else if (scene === 'wicket') { eye = V(.95, .62, 1.75 - since * .12); look = V(-.05, .62, -1.2); fov = tall ? 62 : 44; this.focus = .6; }
    else if (scene === 'rope') { const s = this.side; eye = V(s + (s > 0 ? -2.1 : 2.1), 1.75, -26.4); look = V(lerp(ball[0], s, .3), clamp(ball[1] * .7, .25, 3), Math.max(-24.6, ball[2])); fov = tall ? 64 : 52; }
    else if (scene === 'six') { eye = V(this.stand, 1.1, 1.4); look = V(ball[0] * .9, clamp(ball[1], 1.4, 12), Math.min(ball[2], -9)); fov = (tall ? 52 : 40) - Math.min(9, (m.now - this.from) * 7); }
    else if (m.phase === 'replay') {
      const p = d.ball.p, s = d.plan ? d.moment() : 0, away = ease((s - .12) / .5);
      if (m.shot === 'catch') { const f = (d.held && team?.holder || team?.chaser || team?.holder || m.fielder).p || [0, -16]; eye = V(clamp(f[0] + (f[0] > 0 ? -3.4 : 3.4), -7.4, 7.2), 1.5, Math.min(f[1] + 3.6, 3.6)); look = V(f[0], clamp(p[1] * .7, .9, 2.4), f[1]); fov = tall ? 56 : 38; this.focus = .8; }
      else if (m.shot === 'near' || m.shot === 'far') { const z = m.shot === 'far' ? -20.12 : 0; eye = V(3.1, 1.15, z + (z ? 1.6 : -1.9)); look = V(-.2, .65, z + (z ? .5 : -.4)); fov = tall ? 58 : 40; this.focus = .8; }
      else if (m.tape.seed % 3 === 1) { eye = V(-.9, 1.9, -7.4); look = V(lerp(-.2, p[0] * .8, away), lerp(.95, clamp(p[1], .8, 3), away), lerp(-1, Math.max(p[2], -5.5), away)); fov = tall ? 46 : 30; this.focus = .8; }       // from down the pitch
      else if (m.tape.seed % 3 === 2) { eye = V(-1.75, 2.15, 2.3); look = V(lerp(.05, p[0], away), lerp(1.05, clamp(p[1], .9, 6), away), lerp(-1.8, Math.max(p[2], -16), away)); fov = tall ? 56 : 40; this.focus = .5; }       // from behind his shoulder
      else { eye = V(3.7, 1.25, -3.6); look = V(lerp(-.15, p[0], away), lerp(.95, Math.max(.8, p[1]), away), lerp(-1.2, Math.max(p[2], -16), away)); fov = tall ? 52 : 36; this.focus = .8; } pace = 11;
    } else if (m.bowling) {       // the player's side is in the field: seen over the bowler's shoulder
      eye = V(2.2, 2.4, -26.2); look = V(.25, 1.0, -6); fov = tall ? 46 : 32;       // to the side of the hoop, which would hide the batter
      if (d && (hit || d.live !== null)) { const p = d.ball.p, away = ease((d.time - (d.hitAt ?? d.live) - .06) / .7), up = team?.running ? 1 : 0; eye = V(lerp(2.2, clamp(1.2 - p[0] * .6, 2, 4.5), away), lerp(2.4, 5 + up * .6, Math.min(1, away * 2.5)), lerp(-26.2, -20.9, away)); look = V(lerp(.25, p[0] * .8, away), lerp(1, clamp(p[1] * .7, .7, 4), away), lerp(-6, clamp(p[2], -16, 3), away)); fov = lerp(fov, tall ? 60 : 44, away); pace = 6; }       // up first and past the board on the right, never through it
    } else {
      const lift = this.high ? 1.1 : 0; eye = V(.46, 2.1 + narrow * .45 + lift, 3.7 + narrow * 1.9 + lift * .8); look = V(.04, .78, -9 + lift * 2); fov = tall ? 50 : 38;
      if (hit) {
        const p = d.ball.p, since = d.time - d.hitAt, away = ease((since - .1) / .85), z = clamp(p[2], -30, 1), six = hit.carry > 23 && hit.rise > .2, both = team?.running ? 1.1 : 0;
        look = V(lerp(look[0], p[0] * .85, away), lerp(look[1], Math.max(p[1] * .6, .7), away), lerp(look[2], Math.min(z, -4), away)); eye = V(lerp(eye[0], clamp(p[0] * .3, -2, 2), away), eye[1] + away * (six ? 1.5 : .9 + both), lerp(eye[2], clamp(z * .42 + 1.5, -9, 3) + both * 1.6, away)); fov = lerp(fov, six ? tall ? 40 : 30 : tall ? 47 + both * 6 : 34 + both * 5, away); pace = 7;
      }
    }
    // A camera has weight: it gathers speed, and slows before it arrives. That is a spring with just enough damping not to swing past.
    if (this.cut) { this.cut = false; this.eye.set(eye[0], eye[1], eye[2]); this.look.set(look[0], look[1], look[2]); this.fov = fov; this.speed.fill(0); } else { const w = pace * 2, e = Math.exp(-dt * w), to = [eye[0], eye[1], eye[2], look[0], look[1], look[2], fov]; for (let i = 0; i < 7; i++) { const o = i < 3 ? this.eye : i < 6 ? this.look : this, k = i < 6 ? 'xyz'[i % 3] : 'fov', off = o[k] - to[i], go = (this.speed[i] + off * w) * dt; o[k] = to[i] + (off + go) * e; this.speed[i] = (this.speed[i] - go * w) * e; } }
    this.focal = this.eye.distanceTo(this.look); const aim = this.aim.copy(this.look);       // focal: what depth of field keeps sharp
    if (scene || m.phase === 'replay') { const t = m.now, far = this.focal * .0035; aim.x += (Math.sin(t * 1.1) + .5 * Math.sin(t * 2.3 + 1)) * far; aim.y += (Math.sin(t * 1.4 + 2) + .5 * Math.sin(t * 2.9)) * far * .75; }       // someone is holding this camera
    this.shake = Math.max(0, this.shake - dt * 5); const c = this.camera, q = this.shake * this.shake * .035; c.position.copy(this.eye); c.position.x += Math.sin(m.now * 71) * q; c.position.y += Math.sin(m.now * 93) * q; c.lookAt(aim); if (Math.abs(this.fov - c.fov) > .01) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
}
