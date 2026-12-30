// Where the match is seen from. Every shot is a place to stand, a point to look at and a lens; the camera glides between them.
import * as THREE from 'three';
import {V, clamp, lerp, ease} from './rig.js';

export class Director {
  constructor() { this.camera = new THREE.PerspectiveCamera(42, 1, .3, 260); this.eye = new THREE.Vector3(); this.look = new THREE.Vector3(); this.want = new THREE.Vector3(); this.high = false; this.shaky = true; this.shake = 0; this.cut = true; }
  size(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  bump(force) { if (this.shaky) this.shake = Math.min(1, force); }
  // m: {phase, now, delivery, fielder, side}
  update(dt, m) {
    const d = m.delivery, hit = d?.hit, tall = this.camera.aspect < 1, narrow = clamp(1.6 - this.camera.aspect, 0, 1); let eye, look, fov, pace = 5;
    if (m.phase === 'menu' || m.phase === 'over') { const a = m.now * .07; eye = V(2.9 + Math.sin(a) * .4, 1.55, -4.0 + Math.cos(a) * .3); look = V(-.35, tall ? .62 : .95, -1.0); fov = tall ? 50 : 34; }
    else if (m.phase === 'replay') {
      const p = d.ball.p, s = d.plan ? d.moment() : 0, away = ease((s - .12) / .5);
      if (m.shot === 'catch') { const f = m.fielder.p; eye = V(f[0] + (f[0] > 0 ? -3.4 : 3.4), 1.5, f[1] + 3.6); look = V(f[0], clamp(p[1] * .7, .9, 2.4), f[1]); fov = tall ? 56 : 38; }
      else { eye = V(3.7, 1.25, -3.6); look = V(lerp(-.15, p[0], away), lerp(.95, Math.max(.8, p[1]), away), lerp(-1.2, Math.max(p[2], -16), away)); fov = tall ? 52 : 36; } pace = 11;
    } else {
      const lift = this.high ? 1.1 : 0; eye = V(.46, 2.1 + narrow * .45 + lift, 3.7 + narrow * 1.9 + lift * .8); look = V(.04, .78, -9 + lift * 2); fov = tall ? 50 : 38;
      if (hit) {
        const p = d.ball.p, since = d.time - d.hitAt, away = ease((since - .1) / .85), z = clamp(p[2], -30, 1), six = hit.carry > 23 && hit.rise > .2;
        look = V(lerp(look[0], p[0] * .85, away), lerp(look[1], Math.max(p[1] * .6, .7), away), lerp(look[2], Math.min(z, -4), away)); eye = V(lerp(eye[0], clamp(p[0] * .3, -2, 2), away), eye[1] + away * (six ? 1.5 : .9), lerp(eye[2], clamp(z * .42 + 1.5, -9, 3), away)); fov = lerp(fov, six ? tall ? 40 : 30 : tall ? 47 : 34, away); pace = 7;
      }
    }
    const k = this.cut ? 1 : 1 - Math.exp(-dt * pace); this.cut = false; this.eye.lerp(this.want.set(eye[0], eye[1], eye[2]), k); this.look.lerp(this.want.set(look[0], look[1], look[2]), k);
    this.shake = Math.max(0, this.shake - dt * 5); const c = this.camera, q = this.shake * this.shake * .035; c.position.copy(this.eye); c.position.x += Math.sin(m.now * 71) * q; c.position.y += Math.sin(m.now * 93) * q; c.lookAt(this.look); fov = lerp(c.fov, fov, k); if (Math.abs(fov - c.fov) > .01) { c.fov = fov; c.updateProjectionMatrix(); }
  }
}
