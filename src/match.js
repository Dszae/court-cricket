// The match: court, players, camera and the flow from ball to ball.
import * as THREE from 'three';
import {Human, Batter, Bowler, Umpire, RUNUP, ease} from './people.js';
import {makeWorld, bowl, makeDelivery, newInnings, tally, BALL, SIDE, PITCH, CREASE, ROPE, STUMPS} from './physics.js';

const {clamp, lerp} = THREE.MathUtils, SKY = '#a9c7dc';
const flat = (color, extra) => new THREE.MeshLambertMaterial({color, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...extra});

function court({data, maps}, info) {
  const group = new THREE.Group(), wide = info.stride;
  const numbers = new THREE.InterleavedBuffer(new Float32Array(data.court), wide / 4), bytes = new THREE.InterleavedBuffer(new Uint8Array(data.court), wide), signed = new THREE.InterleavedBuffer(new Int8Array(data.court), wide);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(numbers, 3, 0)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(numbers, 2, 3));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(signed, 3, 20, true)); g.setAttribute('color', new THREE.InterleavedBufferAttribute(bytes, 3, 24, true));
  const materials = info.parts.map((p, i) => {
    g.addGroup(p.start, p.count, i); const map = maps[p.kind] || null;
    // Pictures are stored at half brightness around their average, so they are doubled here.
    const m = new THREE.MeshLambertMaterial({map, vertexColors: true, color: map ? new THREE.Color(2, 2, 2) : '#ffffff', side: THREE.DoubleSide});
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= pow(vColor.rgb, vec3(2.2));'); };
    m.userData.back = p.back; return m;
  });
  group.userData.back = materials.filter(m => m.userData.back);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -20), 120);
  const mesh = new THREE.Mesh(g, materials); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(260, 40), new THREE.MeshLambertMaterial({color: "#8f9a78"})); ground.rotation.x = -Math.PI / 2; ground.position.y = -.24; group.add(ground);
  return group;
}

function pitch() {
  const group = new THREE.Group(), lay = (w, l, x, z, color, y = .01) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), flat(color)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; group.add(m); };
  // Coir matting, as used on hard courts, with the creases painted on it.
  lay(2.7, PITCH + 2.4, 0, -PITCH / 2, '#a9855a', .004);
  for (const [z, s] of [[0, -1], [-PITCH, 1]]) { lay(2.64, .05, 0, z, '#f6f3ea'); lay(3, .05, 0, z + s * CREASE, '#f6f3ea'); for (const x of [-1.32, 1.32]) lay(.05, 1.9, x, z + s * .85, '#f6f3ea'); }
  // The court's own rectangle. Six and four are over the front line, and either side line is out.
  for (const s of [-1, 1]) lay(.1, ROPE + 2.72, s * SIDE, (2.72 - ROPE) / 2, '#f0c531');
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 2 * SIDE, 8), new THREE.MeshLambertMaterial({color: '#fffdf4'})); rope.rotation.z = Math.PI / 2; rope.position.set(0, .07, -ROPE); group.add(rope);
  return group;
}

class Wicket {
  constructor(scene, z, y) {
    const wood = new THREE.MeshStandardMaterial({color: '#e2bd7c', roughness: .6}); this.parts = [];
    for (const x of [-1, 0, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, STUMPS.height, 10), wood); m.position.set(x * .096, y + STUMPS.height / 2, z); this.parts.push(m); }
    for (const x of [-.5, .5]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .1, 6), wood); m.rotation.z = Math.PI / 2; m.position.set(x * .096, y + STUMPS.height + .009, z); this.parts.push(m); }
    this.parts.forEach(m => { m.castShadow = true; m.home = [m.position.clone(), m.quaternion.clone()]; scene.add(m); });
  }
  reset() { this.parts.forEach(m => { m.position.copy(m.home[0]); m.quaternion.copy(m.home[1]); m.v = null; }); }
  break(x) { this.parts.forEach((m, i) => { const bail = i > 2, near = Math.max(0, 1 - Math.abs(m.position.x - x) * 6); m.v = new THREE.Vector3((m.position.x - x) * 6, bail ? 2.6 : near * 1.3, bail ? 2 : near * 4.5); m.w = new THREE.Vector3(bail ? 12 : near * 7, 0, (m.position.x - x) * 14); m.low = bail ? .012 : .02 + (1 - near) * .33; }); }
  update(dt) { for (const m of this.parts) if (m.v) { m.v.y -= 9.81 * dt; m.position.addScaledVector(m.v, dt); if (m.position.y < m.low) { m.position.y = m.low; m.v.set(m.v.x * .5, 0, m.v.z * .5); m.w.multiplyScalar(.5); } m.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(m.w.x * dt, 0, m.w.z * dt))); } }
}

export class Match {
  // tell(kind, detail) reports sounds and results to the app.
  constructor(renderer, assets, info, tell, random = Math.random) {
    this.renderer = renderer; this.tell = tell; this.random = random; this.now = 0; this.world = makeWorld(info.court);
    const scene = this.scene = new THREE.Scene(); scene.background = new THREE.Color(SKY); scene.fog = new THREE.Fog('#c3d5df', 60, 230);
    this.camera = new THREE.PerspectiveCamera(42, 1, .25, 400);
    scene.add(new THREE.HemisphereLight('#dcebf7', '#9a8d78', 1.55));
    const sun = this.sun = new THREE.DirectionalLight('#fff0d6', 2.7); sun.position.set(-17, 30, 7); sun.target.position.set(0, 0, -15); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, {left: -26, right: 26, top: 24, bottom: -24, near: 5, far: 75}); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; scene.add(sun, sun.target);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
    // A soft sky: darker overhead, bright towards the horizon.
    const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 20, 12), new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying float h; void main(){h=normalize(position).y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float h; void main(){vec3 c=mix(vec3(.80,.87,.91),vec3(.33,.55,.80),pow(clamp(h*1.6,0.,1.),.7)); gl_FragColor=vec4(c,1.);}'})); scene.add(dome);
    const place = court(assets, info.court); this.back = place.userData.back; scene.add(place, pitch());
    const man = k => { const h = new Human(info[k], assets.data[k], assets.maps[k]); scene.add(h.root); return h; };
    this.batter = new Batter(man('batter')); scene.add(this.batter.bat); this.bowler = new Bowler(man('bowler')); this.umpire = new Umpire(man('umpire'));
    this.near = new Wicket(scene, 0, 0); this.far = new Wicket(scene, -PITCH, 0);
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL.radius, 20, 14), new THREE.MeshStandardMaterial({color: '#b5161c', roughness: .35, emissive: '#3a0305'})); this.ball.castShadow = true;
    const seam = new THREE.Mesh(new THREE.TorusGeometry(BALL.radius, .0025, 5, 28), new THREE.MeshStandardMaterial({color: '#f3ead2'})); this.ball.add(seam); scene.add(this.ball);
    this.trail = Array.from({length: 14}, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(BALL.radius * (1 - i / 16), 8, 6), new THREE.MeshBasicMaterial({color: '#ffe3c0', transparent: true, opacity: .34 * (1 - i / 14), depthWrite: false})); scene.add(m); return m; }); this.path = [];
    this.eye = new THREE.Vector3(); this.aim = new THREE.Vector3(); this.phase = 'menu'; this.innings = newInnings(); this.wait = 0; this.standBy(); this.view(1, true);
  }
  size(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  standBy() { this.delivery = null; this.sign = null; this.near.reset(); this.path.length = 0; }
  start() { this.innings = newInnings(); this.tell('innings', this.innings); this.next(1.4); }
  next(wait) { this.standBy(); this.phase = 'ready'; this.clock = -RUNUP - wait; this.bowler.from = null; this.tell('ready'); }
  swing(shot) {
    const d = this.delivery; if (this.phase !== 'ball' || !d || !d.swing(shot)) return false;
    return true;
  }
  update(dt) {
    dt = Math.min(dt, .05); this.now += dt; this.clock = (this.clock ?? -9) + (this.phase === 'menu' ? 0 : dt);
    if (this.phase === 'ready' && this.clock >= 0) {
      this.thrown = bowl(this.world, this.random, Math.min(.16, this.innings.sixes * .02)); this.delivery = makeDelivery(this.world, this.thrown); this.phase = 'ball'; this.tell('bowled', this.thrown); dt = this.clock;
    }
    if (this.delivery) for (const e of this.delivery.step(dt)) this.react(e);
    const p = this.delivery?.ball.p, watch = p && p[2] < .3 && (this.phase === 'ball' || this.now - this.done < 2) ? p : [.4, 1.6, -18];
    this.bowler.update(this.now, this.phase === 'menu' ? -9 : this.clock, p && p[2] < -1 && this.clock > .5 ? p : [0, 1, 0]);
    this.batter.update(this.now, dt, {ready: this.phase === 'ready' && this.clock > -.75 || this.phase === 'ball', delivery: this.delivery, watch: this.delivery ? watch : [.45, 1.7, -19]});
    this.umpire.update(this.now, dt, this.phase === 'result' && this.now - this.done > .35 ? this.sign : null);
    this.near.update(dt); this.drawBall(dt);
    if (this.phase === 'result' && this.now - this.done > this.wait) { if (this.innings.over) { this.phase = 'over'; this.tell('over', this.innings); } else this.next(.5); }
    this.view(dt); this.renderer.render(this.scene, this.camera);
  }
  react(e) {
    if (e.kind === 'bat') this.tell('bat', {...e, early: this.delivery.early});
    else if (e.kind === 'ground' && e.force > 1) this.tell('bounce', e);
    if (e.kind !== 'result') return;
    if (this.delivery.bowled) { this.near.break(this.delivery.ball.p[0]); this.tell('stumps'); }
    this.innings = tally(this.innings, this.delivery.result); this.phase = 'result'; this.done = this.now; this.sign = e.runs === 6 ? 'six' : e.runs === 4 ? 'four' : e.runs ? null : 'out';
    this.wait = e.runs === 6 ? 3.4 : e.runs === 4 ? 2.4 : 2.2;
    this.tell('result', {...e, innings: this.innings, early: this.delivery.plan ? this.delivery.early : null, far: this.delivery.distance});
  }
  drawBall(dt) {
    const d = this.delivery;
    if (d) { this.ball.position.fromArray(d.ball.p); this.ball.scale.setScalar(1 + Math.max(0, this.ball.position.distanceTo(this.eye) - 8) * .05); const w = d.ball.spin, s = Math.hypot(...w); if (s > .1) this.ball.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...w).divideScalar(s), s * dt)); }
    else { this.ball.position.copy(this.bowler.hand()); this.ball.scale.setScalar(1); }
    if (d) { this.path.unshift(this.ball.position.clone()); this.path.length = Math.min(this.path.length, 15); }
    this.trail.forEach((m, i) => { const p = this.path[i + 1]; m.visible = !!p && !!d; if (p) m.position.copy(p); });
  }
  // A broadcast view from behind the batter. After a clean hit it lifts and follows the ball.
  view(dt, now) {
    const d = this.delivery, hit = d?.hit, tall = this.camera.aspect < 1, side = Math.min(1, Math.max(0, 1.6 - this.camera.aspect));
    let eye = [.42, 2.15 + side * .5, 4.1 + side * 2.2], aim = [.02, .72, -9], fov = tall ? 52 : 38;
    if (this.phase === 'menu' || this.phase === 'over') { const a = this.now * .07; eye = [2.6 + Math.sin(a) * .5, 1.75, -4.4 + Math.cos(a) * .3]; aim = [-.2, 1.0, -.6]; fov = tall ? 60 : 36; }
    else if (hit) { const p = d.ball.p, away = ease((d.time - (d.swungAt + .16) - .12) / .9), z = clamp(p[2], -44, 2); aim = [lerp(aim[0], p[0] * .8, away), lerp(aim[1], Math.max(p[1] * .55, .6), away), lerp(aim[2], z, away)]; eye = [lerp(eye[0], p[0] * .25, away), eye[1] + away * 1.5, lerp(eye[2], Math.min(3.2, z * .3 + 2), away)]; fov = lerp(fov, tall ? 48 : 34, away); }
    const k = now ? 1 : 1 - Math.exp(-dt * (hit ? 9 : 5)); this.eye.lerp(new THREE.Vector3(...eye), k); this.aim.lerp(new THREE.Vector3(...aim), k);
    this.back.forEach(m => { m.visible = this.eye.z < .9; }); this.camera.position.copy(this.eye); this.camera.lookAt(this.aim); const f = now ? fov : lerp(this.camera.fov, fov, k); if (Math.abs(f - this.camera.fov) > .01) { this.camera.fov = f; this.camera.updateProjectionMatrix(); }
  }
}
