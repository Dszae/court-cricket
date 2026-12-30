// Court, sky, wickets, ball and shadows. The model stores each spot's colour and how much sky it sees (tools/export_court.py).
// The sun is added here, with one shadow picture of the campus, drawn again only when the sun has moved.
import * as THREE from 'three';
import {BALL, COURT, STUMPS} from './config.js';
import {lightAt} from './light.js';

// AgX keeps bright colours believable but looks flat, so a little contrast and colour go back in.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', 'vec3 CustomToneMapping( vec3 color ) { color = pow( AgXToneMapping( color ), vec3( 1.14 ) ); return clamp( mix( vec3( dot( color, vec3( .2126, .7152, .0722 ) ) ), color, 1.22 ), 0., 1. ); }');

const LIVE = 1;       // layer for what moves and casts a shadow
export const live = o => { o.traverse(m => m.layers.enable(LIVE)); return o; };
export const still = o => { o.updateMatrix(); o.matrixAutoUpdate = false; return o; };
const color = v => new THREE.Color(v[0], v[1], v[2]);

// One set of values for everything that is lit.
const U = {sun: {value: new THREE.Vector3(0, 1, 0)}, sunColor: {value: new THREE.Color()}, skyColor: {value: new THREE.Color()}, bounce: {value: new THREE.Color()}, zenith: {value: new THREE.Color()}, horizon: {value: new THREE.Color()}, glow: {value: 0}, time: {value: 0}, sunMatrix: {value: new THREE.Matrix4()}, sunDepth: {value: null}, sunSize: {value: 2048}, shade: {value: null}, cloud: {value: null}};
const SHADOW = `
uniform mat4 sunMatrix; uniform sampler2D sunDepth; uniform float sunSize;
float under(vec2 at, float d) { return step(d, dot(texture2D(sunDepth, at).rgb, vec3(1., 1. / 255., 1. / 65025.))); }
float patch4(vec2 at, float d) { vec2 t = at * sunSize - .5, f = fract(t); t = (floor(t) + .5) / sunSize; float e = 1. / sunSize; return mix(mix(under(t, d), under(t + vec2(e, 0.), d), f.x), mix(under(t + vec2(0., e), d), under(t + e, d), f.x), f.y); }
float sunlit(vec3 p, vec3 n) {
  vec3 q = (sunMatrix * vec4(p + n * 180. / sunSize, 1.)).xyz * .5 + .5; vec2 edge = min(q.xy, 1. - q.xy); if (min(edge.x, edge.y) < .004 || q.z > .998) return 1.; float d = q.z - .0005;
#ifdef SOFT
  float e = 1.1 / sunSize; return .25 * (patch4(q.xy + vec2(-e, -e), d) + patch4(q.xy + vec2(e, -e), d) + patch4(q.xy + vec2(-e, e), d) + patch4(q.xy + vec2(e, e), d));
#else
  return patch4(q.xy, d);
#endif
}`;
const SKY = `
uniform vec3 sun, sunColor, zenith, horizon; uniform float glow;
vec3 heaven(vec3 d) { float up = max(d.y, 0.), near = max(dot(d, sun), 0.); vec3 c = mix(horizon, zenith, pow(up, .42)); return c + sunColor * (.10 * pow(near, 6.) + .22 * pow(near, 48.)) * (.35 + glow); }`;

// Gives three's own materials the campus's shadows and a shine. gloss: 0 to 1, or read from the model when it has the attribute.
export function lit(m, {gloss = 0, model = false, cloth = false, soft = false} = {}) {
  m.onBeforeCompile = s => {
    for (const k of ['sunMatrix', 'sunDepth', 'sunSize', 'sunColor']) s.uniforms[k] = U[k];
    s.vertexShader = `varying vec3 vSpot, vRest; varying float vGloss; ${model ? 'attribute float gloss;' : ''}\n` + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\nvec4 spot = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nspot = instanceMatrix * spot;\n#endif\nvSpot = (modelMatrix * spot).xyz; vRest = position; vGloss = ${model ? 'gloss' : gloss.toFixed(2)};`);
    let f = s.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= inSun;'));
    if (model) f = f.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * vColor.rgb;');       // kit colours are stored the way screens show them
    if (cloth) f = f.replace('#include <normal_fragment_maps>', `if (vGloss < .1) {       // creases: a height over the resting body, turned into slopes on the screen
      vec3 r = vRest * vec3(1., 1., 1.); float h = sin(r.y * 31. + sin(r.x * 17. + r.z * 13.) * 2.1 + r.x * 9.) * .0021 + sin(r.y * 13. - r.x * 23. + sin(r.z * 19. + r.y * 11.) * 1.6) * .0026 + sin((r.x + r.y) * 420.) * sin((r.x - r.y) * 420.) * .00006;
      vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), c = cross(b, normal), e = cross(normal, a); float det = dot(a, c) * faceDirection; vec3 slope = sign(det) * (dFdx(h) * c + dFdy(h) * e); normal = normalize(abs(det) * normal - slope); }`);
    s.fragmentShader = `${soft ? '#define SOFT\n' : ''}varying vec3 vSpot, vRest; varying float vGloss; uniform vec3 sunColor;\n${SHADOW}\n` + f.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nfloat inSun = sunlit(vSpot, vec3(0., .3, 0.));').replace('#include <opaque_fragment>', `
      #if NUM_DIR_LIGHTS > 0
      { vec3 v = normalize(vViewPosition), l = directionalLights[0].direction, h = normalize(v + l); float tight = mix(10., 130., vGloss), edge = pow(1. - max(dot(normal, v), 0.), 4.); outgoingLight += sunColor * inSun * max(dot(normal, l), 0.) * pow(max(dot(normal, h), 0.), tight) * vGloss * .8 + reflectedLight.indirectDiffuse * edge * (.35 + vGloss); }
      #endif
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `lit${gloss}${model}${cloth}${soft}`; return m;
}

// The campus. look: relief (bumps), gloss, sway (moves in the wind), card (a leaf), glass, floor (the flat pictures).
const LOOK = {plain: {gloss: .12}, plaster: {gloss: .05, bump: .55}, brick: {gloss: .08, bump: .9}, concrete: {gloss: .1, bump: .7}, grass: {bump: 1}, stone: {gloss: .06, bump: 1.1}, glass: {glass: true}, foliage: {sway: true, dim: .55}, leaf: {sway: true, card: true}};
function campus(kind, map, quality, extra = {}) {
  const l = {...LOOK[kind], ...extra}, on = (name, yes) => yes ? `#define ${name}\n` : '', bump = quality.relief && l.bump, defines = on('MAP', map) + on('BUMP', bump) + on('SWAY', l.sway) + on('CARD', l.card) + on('GLASS', l.glass) + on('FLOOR', l.floor) + on('NEAR', l.near) + on('SOFT', quality.soft) + on('RICH', quality.relief);
  const uniforms = {...U, map: {value: map || null}, open: {value: l.open || null}, grain: {value: l.grain || null}};
  return new THREE.ShaderMaterial({uniforms, side: THREE.DoubleSide, vertexColors: false, vertexShader: defines + `
    ${l.floor ? '' : 'attribute vec4 paint;'} uniform float time; varying vec3 vSpot, vNormal2; varying vec4 vPaint; varying vec2 vAt;
    void main() {
      vec3 p = position; vAt = uv;
      #ifdef FLOOR
      vPaint = vec4(1.); vNormal2 = vec3(0., 1., 0.);
      #else
      vPaint = paint; vNormal2 = normal;
      #endif
      #ifdef SWAY
      float high = smoothstep(.3, 5., p.y), w = time * 1.3 + p.x * .35 + p.z * .28; p.xz += vec2(sin(w) + .5 * sin(w * 2.3 + p.y), cos(w * .8)) * .035 * high;
      #ifdef CARD
      p += normal * sin(time * 3.1 + p.x * 7. + p.y * 9.) * .016 * uv.y;
      #endif
      #endif
      vSpot = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }`, fragmentShader: defines + `
    uniform vec3 skyColor, bounce; uniform sampler2D map, open, shade, grain; varying vec3 vSpot, vNormal2; varying vec4 vPaint; varying vec2 vAt;
    ${SKY}${SHADOW}
    void main() {
      vec3 n = normalize(vNormal2), view = normalize(cameraPosition - vSpot), albedo = pow(vPaint.rgb, vec3(2.2)); float up = vPaint.a, gloss = ${(l.gloss || 0).toFixed(2)};
      #ifdef CARD
      vec4 leaf = texture2D(map, vAt); if (leaf.a < .45) discard; albedo *= leaf.r * 2.1;
      #elif defined(FLOOR)
      albedo = texture2D(map, vAt).rgb; up = texture2D(open, vAt).r;
      #elif defined(MAP)
      vec3 t = texture2D(map, vAt).rgb; albedo *= t.b * 2.;
      #ifdef BUMP
      vec3 side = abs(n), u = side.x > side.y && side.x > side.z ? vec3(0., 0., -1.) : vec3(-1., 0., 0.), v = side.y > side.x && side.y > side.z ? vec3(0., 0., -1.) : vec3(0., 1., 0.); vec2 slope = (t.rg * 2. - 1.) * ${(bump || 0).toFixed(2)}; n = normalize(n + u * slope.x + v * slope.y);
      #endif
      #endif
      albedo *= ${(l.dim || 1).toFixed(2)};
      #if defined(FLOOR) && defined(RICH)
      { vec3 g = texture2D(grain, vSpot.xz * .62).rgb, fine = texture2D(grain, vSpot.zx * 2.3).rgb; vec2 slope = (g.rg + fine.rg - 1.) * .55;
      #ifdef NEAR
        float mat = step(abs(vSpot.x), 1.36) * step(vSpot.z, 1.25) * step(-21.37, vSpot.z), far = smoothstep(3., 9., distance(cameraPosition, vSpot)); slope = mix(slope, vec2(cos(vSpot.x * 184.8) * .28, cos(vSpot.z * 184.8) * .28) * (1. - far), mat); gloss = mix(.16, .03, mat);
      #endif
        albedo *= .86 + .28 * fine.b; n = normalize(vec3(slope.x, 1., slope.y)); }
      #endif
      float facing = dot(n, sun), light = facing > 0. ? sunlit(vSpot, normalize(vNormal2)) : 0.;
      #ifdef SWAY
      facing = facing * .6 + .4; light = sunlit(vSpot, sun * 3.); vec3 through = albedo * vec3(1.1, 1.25, .5) * pow(max(dot(-view, sun), 0.), 3.) * .7;       // light comes through leaves
      #endif
      #ifdef NEAR
      vec2 o = vec2(.0016, .0008); float man = .25 * (texture2D(shade, vAt + o).r + texture2D(shade, vAt - o).r + texture2D(shade, vAt + vec2(o.x, -o.y)).r + texture2D(shade, vAt + vec2(-o.x, o.y)).r); light *= man; up *= .82 + .18 * man;
      #endif
      vec3 c = albedo * (sunColor * max(facing, 0.) * light + skyColor * up + bounce * (1. - up) * (.55 + .45 * up));
      #ifdef SWAY
      c += through * sunColor * light;
      #endif
      vec3 h = normalize(view + sun); float graze = pow(1. - max(dot(n, view), 0.), 5.);
      #ifdef GLASS
      vec3 r = reflect(-view, n); vec3 seen = r.y > 0. ? heaven(normalize(r)) : bounce * .6; seen = mix(bounce * .4, seen, smoothstep(-.05, .25, r.y) * (.35 + .65 * up)); c = albedo * .35 * (skyColor * up + bounce) + seen * (.16 + .84 * graze) + sunColor * light * pow(max(dot(n, h), 0.), 400.) * 6.;
      #else
      c += (sunColor * light * max(facing, 0.) * pow(max(dot(n, h), 0.), 28.) + skyColor * up * graze * .6) * gloss;
      #endif
      float away = distance(cameraPosition, vSpot); c = mix(c, horizon * .85, (1. - exp(-away * .0022)) * (.7 + .5 * glow));
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
}
function heavens() {
  return new THREE.ShaderMaterial({uniforms: U, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); }', fragmentShader: `
    uniform sampler2D cloud; uniform vec3 skyColor; uniform float time; varying vec3 vWay; ${SKY}
    void main() {
      vec3 d = normalize(vWay), c = heaven(d); float up = max(d.y, 0.), near = max(dot(d, sun), 0.);
      c += sunColor * smoothstep(.99955, .9998, dot(d, sun)) * 14.;
      vec2 at = d.xz / (up + .16) * .13 + vec2(time * .0011, time * .0004); float puff = texture2D(cloud, at).r * .62 + texture2D(cloud, at * 2.9 + .31).r * .38, thick = smoothstep(.47, .72, puff) * smoothstep(.015, .16, up), lee = texture2D(cloud, at + sun.xz * .012).r;
      vec3 white = skyColor * 1.05 + sunColor * (.16 + .30 * clamp((puff - lee) * 4. + .5, 0., 1.) + .5 * pow(near, 10.)); c = mix(c, white, thick * .88);
      float turn = atan(d.x, -d.z) / 6.2831853, back = .055 + .075 * texture2D(cloud, vec2(turn * 2., .13)).r + .02 * texture2D(cloud, vec2(turn * 9., .4)).r, front = .012 + .06 * texture2D(cloud, vec2(turn * 3., .63)).r + .012 * texture2D(cloud, vec2(turn * 14., .8)).r;       // the hills round the valley
      vec3 haze = mix(horizon, zenith, .35); c = mix(c, haze * .82, smoothstep(.003, -.003, d.y - back)); c = mix(c, haze * vec3(.5, .6, .6), smoothstep(.003, -.003, d.y - front));
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
}
const depth = card => new THREE.ShaderMaterial({side: THREE.DoubleSide, uniforms: {map: {value: card || null}}, vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `uniform sampler2D map; varying vec2 vAt; void main() { ${card ? 'if (texture2D(map, vAt).a < .45) discard;' : ''} vec3 v = fract(gl_FragCoord.z * vec3(1., 255., 65025.)); v.xy -= v.yz / 255.; gl_FragColor = vec4(v, 1.); }`});

function slab([x0, x1, z0, z1], y, material) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x1, y, z0, x0, y, z1, x1, y, z1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 2, 1, 1, 2, 3]); return still(new THREE.Mesh(g, material));
}

export class Court {
  constructor(scene, {data, maps}, info, quality) {
    const W = info.stride, buffer = data.court, floats = new THREE.InterleavedBuffer(new Float32Array(buffer, 0, info.points * W / 4), W / 4), signed = new THREE.InterleavedBuffer(new Int8Array(buffer, 0, info.points * W), W), bytes = new THREE.InterleavedBuffer(new Uint8Array(buffer, 0, info.points * W), W), g = new THREE.BufferGeometry(), [corners, order] = info.blockers, start = info.points * W;
    for (const t of Object.values(maps)) t.anisotropy = quality.sharp;
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(floats, 3, 0)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(floats, 2, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(signed, 3, 20, true)); g.setAttribute('paint', new THREE.InterleavedBufferAttribute(bytes, 4, 24, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, start, info.indices), 1));
    U.cloud.value = maps.cloud; this.back = [];
    const materials = info.parts.map((p, i) => { g.addGroup(p.start, p.count, i); const m = campus(p.kind, maps[p.kind], quality); if (p.back) this.back.push(m); return m; });
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -20), 120); scene.add(still(new THREE.Mesh(g, materials)));
    const ground = {floor: true, grain: maps.concrete}; scene.add(slab(info.near, .002, campus('plain', maps.floor, quality, {...ground, near: true, open: maps.floorSky, gloss: .14})), slab(info.far, -.2, campus('plain', maps.ground, quality, {...ground, open: maps.groundSky, gloss: .04})));
    const sky = still(new THREE.Mesh(new THREE.SphereGeometry(170, 32, 20, 0, Math.PI * 2, 0, Math.PI * .54), heavens())); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
    // The campus as the sun sees it: everything that blocks light, and the leaves.
    this.casters = new THREE.Scene(); this.casters.matrixWorldAutoUpdate = false; const solid = depth(), b = new THREE.BufferGeometry(), at = start + info.indices * 4; b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buffer, at, corners * 3), 3)); b.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, at + corners * 12, order), 1)); const add = (geometry, m) => { const o = new THREE.Mesh(geometry, m); o.frustumCulled = false; this.casters.add(o); }; add(b, solid);
    for (const p of info.parts) if (p.kind === 'leaf' || p.kind === 'foliage') { const part = new THREE.BufferGeometry(); part.setAttribute('position', g.attributes.position); part.setAttribute('uv', g.attributes.uv); part.setIndex(g.index); part.setDrawRange(p.start, p.count); add(part, p.kind === 'leaf' ? this.leafDepth ??= depth(maps.leaf) : solid); }
    this.depth = new THREE.WebGLRenderTarget(quality.sun, quality.sun, {minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter}); this.eye = new THREE.OrthographicCamera(-33, 33, 33, -33, 1, 130); U.sunDepth.value = this.depth.texture; U.sunSize.value = quality.sun;
    // Shadows of the players and the ball fall on one flat floor, so they are one small picture laid over it.
    this.shade = new THREE.WebGLRenderTarget(quality.shade, quality.shade * 2, {depthBuffer: false}); U.shade.value = this.shade.texture; this.near = info.near; this.sunward = new THREE.Camera(); this.sunward.layers.set(LIVE); this.black = new THREE.MeshBasicMaterial({color: 0, side: THREE.DoubleSide});
    // Wire netting as one see-through picture.
    this.tinted = []; const N = 32, dots = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (x + y) % 16, c = (x - y + 32) % 16, wire = Math.min(a, 16 - a, c, 16 - c) < 1; dots.set([120, 124, 124, wire ? 200 : 0], (y * N + x) * 4); }
    const wire = new THREE.DataTexture(dots, N, N); wire.colorSpace = THREE.SRGBColorSpace; wire.wrapS = wire.wrapT = THREE.RepeatWrapping; wire.generateMipmaps = true; wire.minFilter = THREE.LinearMipmapLinearFilter; wire.magFilter = THREE.LinearFilter; wire.needsUpdate = true;
    for (const behind of [false, true]) {
      const p = [], u = [], ix = []; for (const {a, b: c} of info.nets) { if (a[1] > .9 !== behind) continue; const l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = p.length / 3; p.push(a[0], .3, a[1], c[0], .3, c[1], a[0], 4.2, a[1], c[0], 4.2, c[1]); u.push(0, 0, l * 5, 0, 0, 19, l * 5, 19); ix.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
      const n = new THREE.BufferGeometry(); n.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); n.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); n.setIndex(ix); const m = new THREE.MeshBasicMaterial({map: wire, transparent: true, depthWrite: false, side: THREE.DoubleSide}); this.tinted.push(m); scene.add(still(new THREE.Mesh(n, m))); if (behind) this.back.push(m);
    }
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2 * COURT.side, 8), lit(new THREE.MeshLambertMaterial({color: '#fffdf4'}))); rope.rotation.z = Math.PI / 2; rope.position.set(0, .06, -COURT.front); scene.add(still(rope));
    this.sun = new THREE.DirectionalLight(); this.open = new THREE.HemisphereLight(); scene.add(this.sun, this.open); this.at(15);
  }
  // Sets the hour. The campus's shadow picture follows at the next frame.
  at(hour) {
    if (this.hour === hour) return; this.hour = hour; const l = this.now = lightAt(hour), [sx, sy, sz] = l.shadow, [x0, x1, z0, z1] = this.near, w = x1 - x0, d = z1 - z0; U.sun.value.set(...l.sun); for (const k of ['sunColor', 'zenith', 'horizon', 'bounce']) U[k].value.copy(color(l[k])); U.skyColor.value.copy(color(l.sky)); U.glow.value = l.glow;
    this.sun.position.set(...l.sun); this.sun.color.copy(color(l.sunColor)); this.sun.intensity = Math.PI; this.open.color.copy(color(l.sky)); this.open.groundColor.copy(color(l.bounce)); this.open.intensity = Math.PI; for (const m of this.tinted) m.color.copy(color(l.sky.map((v, i) => v * .8 + l.sunColor[i] * .25)));
    const c = this.sunward; c.projectionMatrix.set(2 / w, -2 * sx / sy / w, 0, -2 * x0 / w - 1, 0, -2 * sz / sy / d, 2 / d, -2 * z0 / d - 1, 0, .1, 0, 0, 0, 0, 0, 1); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const e = this.eye; e.position.set(2 + sx * 65, 2 + sy * 65, -13 + sz * 65); e.up.set(0, 0, -1); e.lookAt(2, 2, -13); e.updateMatrixWorld(); U.sunMatrix.value.multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse); this.stale = true;
  }
  shadows(renderer, scene, time) {
    U.time.value = time % 3600; const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
    if (this.stale) { this.stale = false; renderer.setRenderTarget(this.depth); renderer.setClearColor('#ffffff', 1); renderer.clear(); renderer.render(this.casters, this.eye); }
    renderer.setRenderTarget(this.shade); renderer.setClearColor('#ffffff', 1); renderer.clear(); scene.overrideMaterial = this.black; renderer.render(scene, this.sunward); scene.overrideMaterial = null; renderer.setRenderTarget(null); renderer.toneMapping = tone; renderer.toneMappingExposure = this.now.exposure;
  }
  dispose() { this.depth.dispose(); this.shade.dispose(); }
}

// Soft darkness where feet meet the ground, whatever the sun does.
export class Contact {
  constructor(scene, count) {
    const N = 32, px = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { const r = Math.hypot(i % N - 15.5, Math.floor(i / N) - 15.5) / 15.5; px[i * 4 + 3] = 255 * Math.max(0, 1 - r) ** 1.6; } const map = new THREE.DataTexture(px, N, N); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({map, transparent: true, opacity: .5, depthWrite: false}), count); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.m = new THREE.Matrix4(); this.n = 0; scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(p, size) { const k = size * Math.max(0, 1 - Math.max(0, p[1]) * 1.6); this.m.makeScale(k, 1, k).setPosition(p[0], .008, p[2]); this.mesh.setMatrixAt(this.n++, this.m); }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; }
}

// Both sets of stumps and bails, in two draws.
export class Wickets {
  constructor(scene) {
    const wood = lit(new THREE.MeshLambertMaterial({color: '#e2bd7c'}), {gloss: .35}); this.stumps = new THREE.InstancedMesh(new THREE.CylinderGeometry(.018, .018, STUMPS.height, 8), wood, 6); this.bails = new THREE.InstancedMesh(new THREE.CylinderGeometry(.009, .009, .1, 6), wood, 4); this.parts = [];
    for (const [end, z] of [0, -COURT.pitch].entries()) { for (const x of [-1, 0, 1]) this.parts.push({mesh: this.stumps, i: end * 3 + x + 1, home: [x * .096, STUMPS.height / 2, z], lie: 0, end}); for (const x of [-.5, .5]) this.parts.push({mesh: this.bails, i: end * 2 + x + .5, home: [x * .096, STUMPS.height + .009, z], lie: Math.PI / 2, end}); }
    this.o = new THREE.Object3D(); for (const m of [this.stumps, this.bails]) { m.frustumCulled = false; scene.add(live(m)); } this.reset();
  }
  put(p) { this.o.position.set(p.x, p.y, p.z); this.o.rotation.set(p.a, 0, p.lie + p.b); this.o.updateMatrix(); p.mesh.setMatrixAt(p.i, this.o.matrix); p.mesh.instanceMatrix.needsUpdate = true; }
  reset() { this.down = false; for (const p of this.parts) { [p.x, p.y, p.z] = p.home; p.a = p.b = 0; p.v = null; this.put(p); } }
  break(x, end = 0) { this.down = true; const way = end ? -1 : 1; for (const p of this.parts) if (p.end === end && !p.v) { const bail = p.mesh === this.bails, k = Math.max(0, 1 - Math.abs(p.x - x) * 6); p.v = [(p.x - x) * 6, bail ? 2.6 : k * 1.3, (bail ? 2 : k * 4.5) * way]; p.w = [bail ? 12 : k * 7, (p.x - x) * 14]; p.low = bail ? .012 : .02 + (1 - k) * .33; } }
  update(dt) { if (this.down) for (const p of this.parts) if (p.v) { p.v[1] -= 9.81 * dt; p.x += p.v[0] * dt; p.y += p.v[1] * dt; p.z += p.v[2] * dt; if (p.y < p.low) { p.y = p.low; p.v[0] *= .5; p.v[1] = 0; p.v[2] *= .5; p.w[0] *= .5; p.w[1] *= .5; } p.a += p.w[0] * dt; p.b += p.w[1] * dt; this.put(p); } }
}

const TRAIL = 12, DUST = 16;
export class Ball {
  constructor(scene) {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL.radius, 16, 12), lit(new THREE.MeshLambertMaterial({color: '#b3161c', emissive: '#2a0204'}), {gloss: .8})); this.mesh.add(new THREE.Mesh(new THREE.TorusGeometry(BALL.radius, .0028, 4, 22), lit(new THREE.MeshLambertMaterial({color: '#f3ead2'})))); scene.add(live(this.mesh));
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
