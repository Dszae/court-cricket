// Court, sky, wickets, ball and shadows. The court's own light is stored in its colours and pictures (tools/export_court.py).
import * as THREE from 'three';
import {BALL, COURT, STUMPS} from './config.js';

const LIVE = 1;       // layer for what moves and casts a shadow
export const live = o => { o.traverse(m => m.layers.enable(LIVE)); return o; };
const linear = s => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = pow(vColor.rgb, vec3(2.2));'); };       // colours are stored the way screens show them
export const still = o => { o.updateMatrix(); o.matrixAutoUpdate = false; return o; };
const LIGHT = {day: {court: '#ffffff', sky: '#ffffff', sun: '#fff1da', sunny: 2.0, open: 1.2}, evening: {court: '#e2b79c', sky: '#ecc0a8', sun: '#ffb27a', sunny: 1.45, open: .8}};

function slab([x0, x1, z0, z1], y, material) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x1, y, z0, x0, y, z1, x1, y, z1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 2, 1, 1, 2, 3]); return still(new THREE.Mesh(g, material));
}

export class Court {
  constructor(scene, {data, maps}, info) {
    this.tinted = []; const basic = o => { const m = new THREE.MeshBasicMaterial({fog: false, ...o}); m.userData.base = m.color.clone(); this.tinted.push(m); return m; };
    const W = info.stride, floats = new THREE.InterleavedBuffer(new Float32Array(data.court, 0, info.points * W / 4), W / 4), bytes = new THREE.InterleavedBuffer(new Uint8Array(data.court, 0, info.points * W), W), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(floats, 3, 0)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(floats, 2, 3)); g.setAttribute('color', new THREE.InterleavedBufferAttribute(bytes, 3, 24, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(data.court, info.points * W, info.indices), 1));
    // The detail pictures hold half brightness around their average, so they are doubled.
    this.back = []; const materials = info.parts.map((p, i) => { g.addGroup(p.start, p.count, i); const map = maps[p.kind] || null, m = basic({map, vertexColors: true, color: map ? new THREE.Color(2, 2, 2) : '#ffffff', side: THREE.DoubleSide}); m.onBeforeCompile = linear; if (p.back) this.back.push(m); return m; });
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -20), 120); scene.add(still(new THREE.Mesh(g, materials)));
    // Shadows of the players and the ball fall on one flat floor, so they are one small picture laid over it.
    this.shade = new THREE.WebGLRenderTarget(512, 1024, {depthBuffer: false}); const floor = basic({map: maps.floor}), [x0, x1, z0, z1] = info.near, [sx, sy, sz] = info.sun;
    floor.onBeforeCompile = s => { s.uniforms.shade = {value: this.shade.texture}; s.fragmentShader = 'uniform sampler2D shade;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nvec2 o = vec2(.0016, .0008); float lit = .25 * (texture2D(shade, vMapUv + o).r + texture2D(shade, vMapUv - o).r + texture2D(shade, vMapUv + vec2(o.x, -o.y)).r + texture2D(shade, vMapUv + vec2(-o.x, o.y)).r); diffuseColor.rgb *= mix(vec3(.30, .33, .42), vec3(1.), lit);'); };
    scene.add(slab(info.near, .002, floor), slab(info.far, -.2, basic({map: maps.ground})));
    const c = this.sunward = new THREE.Camera(), w = x1 - x0, d = z1 - z0; c.layers.set(LIVE); c.projectionMatrix.set(2 / w, -2 * sx / sy / w, 0, -2 * x0 / w - 1, 0, -2 * sz / sy / d, 2 / d, -2 * z0 / d - 1, 0, .1, 0, 0, 0, 0, 0, 1); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); this.black = new THREE.MeshBasicMaterial({color: 0, side: THREE.DoubleSide});
    // The picture keeps most of its rows for the horizon, and goes round three times to stay sharp.
    const dome = new THREE.SphereGeometry(170, 36, 30, 0, Math.PI * 2, 0, Math.PI * .54), uv = dome.attributes.uv, at = dome.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, Math.min(.996, 1 - Math.pow(Math.max(0, Math.asin(at.getY(i) / 170) / Math.PI * 2), 2 / 3))); const sky = still(new THREE.Mesh(dome, basic({map: maps.sky, side: THREE.BackSide, depthWrite: false}))); sky.renderOrder = -1; scene.add(sky);
    // Wire netting as one see-through picture.
    const N = 32, dots = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (x + y) % 16, b = (x - y + 32) % 16, wire = Math.min(a, 16 - a, b, 16 - b) < 1; dots.set([88, 92, 92, wire ? 200 : 0], (y * N + x) * 4); }
    const wire = new THREE.DataTexture(dots, N, N); wire.colorSpace = THREE.SRGBColorSpace; wire.wrapS = wire.wrapT = THREE.RepeatWrapping; wire.generateMipmaps = true; wire.minFilter = THREE.LinearMipmapLinearFilter; wire.magFilter = THREE.LinearFilter; wire.needsUpdate = true;
    for (const behind of [false, true]) {
      const p = [], u = [], ix = []; for (const {a, b} of info.nets) { if (a[1] > .9 !== behind) continue; const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = p.length / 3; p.push(a[0], .3, a[1], b[0], .3, b[1], a[0], 4.2, a[1], b[0], 4.2, b[1]); u.push(0, 0, l * 5, 0, 0, 19, l * 5, 19); ix.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
      const n = new THREE.BufferGeometry(); n.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); n.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); n.setIndex(ix); const m = basic({map: wire, transparent: true, depthWrite: false, side: THREE.DoubleSide}); scene.add(still(new THREE.Mesh(n, m))); if (behind) this.back.push(m);
    }
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2 * COURT.side, 8), new THREE.MeshLambertMaterial({color: '#fffdf4'})); rope.rotation.z = Math.PI / 2; rope.position.set(0, .06, -COURT.front); scene.add(still(rope));
    this.sun = new THREE.DirectionalLight(); this.sun.position.set(sx, sy, sz); this.open = new THREE.HemisphereLight('#dcebf7', '#b09c80'); scene.add(this.sun, this.open); this.light('day');
  }
  light(name) { const l = LIGHT[name] || LIGHT.day; for (const m of this.tinted) m.color.copy(m.userData.base).multiply(new THREE.Color(l.court)); this.sun.color.set(l.sun); this.sun.intensity = l.sunny; this.open.intensity = l.open; }
  shadows(renderer, scene) { renderer.setRenderTarget(this.shade); renderer.setClearColor('#ffffff', 1); renderer.clear(); scene.overrideMaterial = this.black; renderer.render(scene, this.sunward); scene.overrideMaterial = null; renderer.setRenderTarget(null); }
}

// Both sets of stumps and bails, in two draws.
export class Wickets {
  constructor(scene) {
    const wood = new THREE.MeshLambertMaterial({color: '#e2bd7c'}); this.stumps = new THREE.InstancedMesh(new THREE.CylinderGeometry(.018, .018, STUMPS.height, 8), wood, 6); this.bails = new THREE.InstancedMesh(new THREE.CylinderGeometry(.009, .009, .1, 6), wood, 4); this.parts = [];
    for (const [end, z] of [0, -COURT.pitch].entries()) { for (const x of [-1, 0, 1]) this.parts.push({mesh: this.stumps, i: end * 3 + x + 1, home: [x * .096, STUMPS.height / 2, z], lie: 0, near: !end}); for (const x of [-.5, .5]) this.parts.push({mesh: this.bails, i: end * 2 + x + .5, home: [x * .096, STUMPS.height + .009, z], lie: Math.PI / 2, near: !end}); }
    this.o = new THREE.Object3D(); for (const m of [this.stumps, this.bails]) { m.frustumCulled = false; scene.add(live(m)); } this.reset();
  }
  put(p) { this.o.position.set(p.x, p.y, p.z); this.o.rotation.set(p.a, 0, p.lie + p.b); this.o.updateMatrix(); p.mesh.setMatrixAt(p.i, this.o.matrix); p.mesh.instanceMatrix.needsUpdate = true; }
  reset() { this.down = false; for (const p of this.parts) { [p.x, p.y, p.z] = p.home; p.a = p.b = 0; p.v = null; this.put(p); } }
  break(x) { this.down = true; for (const p of this.parts) if (p.near) { const bail = p.mesh === this.bails, k = Math.max(0, 1 - Math.abs(p.x - x) * 6); p.v = [(p.x - x) * 6, bail ? 2.6 : k * 1.3, bail ? 2 : k * 4.5]; p.w = [bail ? 12 : k * 7, (p.x - x) * 14]; p.low = bail ? .012 : .02 + (1 - k) * .33; } }
  update(dt) { if (this.down) for (const p of this.parts) if (p.v) { p.v[1] -= 9.81 * dt; p.x += p.v[0] * dt; p.y += p.v[1] * dt; p.z += p.v[2] * dt; if (p.y < p.low) { p.y = p.low; p.v[0] *= .5; p.v[1] = 0; p.v[2] *= .5; p.w[0] *= .5; p.w[1] *= .5; } p.a += p.w[0] * dt; p.b += p.w[1] * dt; this.put(p); } }
}

const TRAIL = 12, DUST = 16;
export class Ball {
  constructor(scene) {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL.radius, 16, 12), new THREE.MeshLambertMaterial({color: '#c01a20', emissive: '#3a0305'})); this.mesh.add(new THREE.Mesh(new THREE.TorusGeometry(BALL.radius, .0028, 4, 22), new THREE.MeshLambertMaterial({color: '#f3ead2'}))); scene.add(live(this.mesh));
    this.trail = new THREE.InstancedMesh(new THREE.SphereGeometry(BALL.radius * .8, 6, 5), new THREE.MeshBasicMaterial({color: '#ffe3c0', transparent: true, opacity: .2, depthWrite: false}), TRAIL); this.trail.frustumCulled = false; scene.add(this.trail); this.path = new Float32Array(TRAIL * 3); this.m = new THREE.Matrix4(); this.turn = new THREE.Quaternion(); this.axis = new THREE.Vector3();
    const g = new THREE.BufferGeometry(); this.dust = new Float32Array(DUST * 3); this.fly = new Float32Array(DUST * 3); g.setAttribute('position', new THREE.BufferAttribute(this.dust, 3)); this.puffs = new THREE.Points(g, new THREE.PointsMaterial({color: '#d9c3a0', size: .07, transparent: true, opacity: 0, depthWrite: false})); this.puffs.frustumCulled = false; this.puffs.visible = false; scene.add(this.puffs);
  }
  clear() { this.n = 0; this.trail.count = 0; }
  puff(at, force) { for (let i = 0; i < DUST; i++) { const a = i * 2.4, s = (.3 + i % 5 * .14) * Math.min(1, force / 7); this.dust.set([at[0], .02, at[2]], i * 3); this.fly.set([Math.cos(a) * s, .3 + i % 3 * .25, Math.sin(a) * s], i * 3); } this.puffs.material.opacity = .55; this.puffs.visible = true; }
  place(p, spin, dt, eye, moving) {
    const m = this.mesh; m.position.set(p[0], p[1], p[2]); m.scale.setScalar(moving ? 1 + Math.max(0, m.position.distanceTo(eye) - 8) * .05 : 1);       // a little bigger far away, or a phone shows two pixels
    if (spin) { const s = Math.hypot(spin[0], spin[1], spin[2]); if (s > .1) m.quaternion.premultiply(this.turn.setFromAxisAngle(this.axis.set(spin[0] / s, spin[1] / s, spin[2] / s), s * dt)); }
    if (moving) { this.path.copyWithin(3, 0, (TRAIL - 1) * 3); this.path[0] = p[0]; this.path[1] = p[1]; this.path[2] = p[2]; this.n = Math.min(TRAIL, this.n + 1); for (let i = 0; i < this.n; i++) { const k = m.scale.x * (1 - i / TRAIL); this.m.makeScale(k, k, k).setPosition(this.path[i * 3], this.path[i * 3 + 1], this.path[i * 3 + 2]); this.trail.setMatrixAt(i, this.m); } this.trail.instanceMatrix.needsUpdate = true; this.trail.count = this.n; }
    if (this.puffs.visible) { const o = this.puffs.material; o.opacity -= dt * 1.1; if (o.opacity <= 0) this.puffs.visible = false; for (let i = 0; i < DUST * 3; i += 3) { this.fly[i + 1] -= 1.2 * dt; for (let k = 0; k < 3; k++) this.dust[i + k] += this.fly[i + k] * dt; } this.puffs.geometry.attributes.position.needsUpdate = true; }
  }
}
