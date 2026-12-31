// Court, sky, wickets, ball and shadows. The model stores each spot's colour and how much sky it sees (tools/export_court.py).
// The sun is added here. The campus's own shadow picture is drawn again only when the sun has moved; the sun light's shadow map
// covers just the court and follows the players, the bat and the ball. The live sky is baked into an environment map for reflections.
import * as THREE from 'three';
import {BALL, COURT, STUMPS} from './config.js';
import {lightAt} from './light.js';

export const live = o => { o.traverse(m => { m.castShadow = m.receiveShadow = true; }); return o; };       // what moves
export const still = o => { o.updateMatrix(); o.matrixAutoUpdate = false; return o; };
const color = v => new THREE.Color(v[0], v[1], v[2]);

// One set of values for everything that is lit.
const U = {sun: {value: new THREE.Vector3(0, 1, 0)}, sunColor: {value: new THREE.Color()}, skyColor: {value: new THREE.Color()}, bounce: {value: new THREE.Color()}, zenith: {value: new THREE.Color()}, horizon: {value: new THREE.Color()}, glow: {value: 0}, time: {value: 0}, sunMatrix: {value: new THREE.Matrix4()}, sunDepth: {value: null}, sunSize: {value: 2048}, cloud: {value: null}};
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

// The hemisphere light already fills the shade, so the environment map only adds reflections. That also saves a lookup.
const MIRROR = `
#if defined( USE_ENVMAP ) && defined( STANDARD )
radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
#endif`;
const SUNLIGHT = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= inSun;');

// Gives three's own materials the campus's shadows and, on Lambert ones, a shine. gloss: 0 to 1, or read from the model when it has the attribute.
export function lit(m, {gloss = 0, model = false, cloth = false, soft = false} = {}) {
  m.onBeforeCompile = s => {
    for (const k of ['sunMatrix', 'sunDepth', 'sunSize', 'sunColor', 'glow']) s.uniforms[k] = U[k];
    s.vertexShader = `varying vec3 vSpot, vRest; varying float vGloss; ${model ? 'attribute float gloss;' : ''}\n` + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\nvec4 spot = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nspot = instanceMatrix * spot;\n#endif\nvSpot = (modelMatrix * spot).xyz; vRest = position; vGloss = ${model ? 'gloss' : gloss.toFixed(2)};`);
    let f = s.fragmentShader.replace('#include <lights_fragment_begin>', SUNLIGHT).replace('#include <lights_fragment_maps>', MIRROR);
    if (model) f = f.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * vColor.rgb; diffuseColor.rgb *= 1. + 1.4 * glow * exp(-14. * dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)));');       // kit colours are stored the way screens show them. Dark cloth is lifted when the sun is low, or navy turns black
    if (cloth) f = f.replace('#include <normal_fragment_maps>', `if (vGloss < .1) {       // creases: a height over the resting body, turned into slopes on the screen
      vec3 r = vRest * vec3(1., 1., 1.); float h = sin(r.y * 31. + sin(r.x * 17. + r.z * 13.) * 2.1 + r.x * 9.) * .0021 + sin(r.y * 13. - r.x * 23. + sin(r.z * 19. + r.y * 11.) * 1.6) * .0026 + sin((r.x + r.y) * 420.) * sin((r.x - r.y) * 420.) * .00006;
      vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), c = cross(b, normal), e = cross(normal, a); float det = dot(a, c) * faceDirection; vec3 slope = sign(det) * (dFdx(h) * c + dFdy(h) * e); normal = normalize(abs(det) * normal - slope); }`);
    s.fragmentShader = `${soft ? '#define SOFT\n' : ''}varying vec3 vSpot, vRest; varying float vGloss; uniform vec3 sunColor; uniform float glow;\n${SHADOW}\n` + f.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nfloat inSun = sunlit(vSpot, vec3(0., .3, 0.));').replace('#include <opaque_fragment>', `
      #if NUM_DIR_LIGHTS > 0 && !defined( STANDARD )
      { vec3 v = normalize(vViewPosition), l = directionalLights[0].direction, h = normalize(v + l); float tight = mix(10., 130., vGloss), edge = pow(1. - max(dot(normal, v), 0.), 4.); outgoingLight += sunColor * inSun * max(dot(normal, l), 0.) * pow(max(dot(normal, h), 0.), tight) * vGloss * .8 + reflectedLight.indirectDiffuse * edge * (.35 + vGloss); }
      #endif
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `lit${gloss}${model}${cloth}${soft}`; return m;
}

// Small repeating surfaces worked out in code. height: 0 to 1 at (u, v). tone holds colour and roughness, normalMap the slopes.
export function surface(N, height, {bump = 1, repeat = [1, 1], low = .7} = {}) {
  const tone = new Uint8Array(N * N * 4), slope = new Uint8Array(N * N * 4), at = (x, y) => height((x + N) % N / N, (y + N) % N / N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, n = new THREE.Vector3((at(x - 1, y) - at(x + 1, y)) * bump, (at(x, y - 1) - at(x, y + 1)) * bump, 1).normalize();
    tone.fill(255 * (low + (1 - low) * at(x, y)), i, i + 3); tone[i + 3] = slope[i + 3] = 255; slope.set([n.x * 127 + 128, n.y * 127 + 128, n.z * 127 + 128], i);
  }
  const [map, normalMap] = [tone, slope].map(px => { const t = new THREE.DataTexture(px, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; });
  return {map, roughnessMap: map, normalMap};
}

// The campus. Walls carry photo-scanned surfaces (tools/pack_scans.py), which only vary the paint underneath.
// look: rough, bump, mean (the scan's average roughness), tile (scans for each unit of the model's own mapping), keep (how much of the scan shows), sway (moves in the wind), card (a leaf), glass, floor (the flat pictures).
const LOOK = {plain: {rough: .72, scan: 'plaster', bump: .5, mean: .91, tile: 1.6, keep: .5}, plaster: {rough: .9, bump: 1, mean: .91, tile: .64}, brick: {rough: .85, bump: 1.3, mean: .8, tile: .36, dye: [.3, .105, .062]}, concrete: {rough: .85, bump: 1.2, mean: .52, tile: .82, keep: .5}, grass: {rough: .95, bump: 1, mean: .69, tile: .6, dim: .6}, stone: {rough: .88, bump: 1.3, mean: .83, tile: .82}, glass: {rough: .06, glass: true}, foliage: {rough: .8, sway: true, dim: .55}, leaf: {rough: .7, sway: true, card: true}};
function campus(kind, maps, quality, extra = {}) {
  const l = {...LOOK[kind], ...extra}, map = l.floor || maps[l.scan || kind], relief = maps[(l.scan || kind) + 'Relief'], m = new THREE.MeshStandardMaterial({side: THREE.DoubleSide, roughness: l.rough}), flags = {MAP: map, BUMP: quality.relief && l.bump && !l.floor, SWAY: l.sway, CARD: l.card, GLASS: l.glass, FLOOR: l.floor, NEAR: l.near, HOOPS: kind === 'plain' && !l.floor, SOFT: quality.soft, RICH: quality.relief};
  for (const k in flags) if (flags[k]) m.defines[k] = '';
  if (l.glass) m.envMapIntensity = 3;
  const own = {map2: {value: map || null}, open: {value: l.open || null}, relief: {value: relief || null}};
  if (l.floor) for (const k of ['concrete', 'mat', 'grass']) { own[k] = {value: maps[k]}; own[k + 'Relief'] = {value: maps[k + 'Relief']}; }
  m.customProgramCacheKey = () => 'campus' + kind;
  m.onBeforeCompile = s => {
    for (const k of ['sun', 'sunColor', 'horizon', 'glow', 'time', 'sunMatrix', 'sunDepth', 'sunSize']) s.uniforms[k] = U[k]; Object.assign(s.uniforms, own);
    s.vertexShader = `
    #ifndef FLOOR
    attribute vec4 paint;
    #endif
    #ifdef HOOPS
    attribute float hoop; varying float vHoop;
    #endif
    uniform float time; varying vec3 vSpot, vNormal2; varying vec4 vPaint; varying vec2 vAt;
    ` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vAt = uv; vNormal2 = normal;
      #ifdef FLOOR
      vPaint = vec4(1.);
      #else
      vPaint = paint;
      #endif
      #ifdef HOOPS
      vHoop = hoop;
      #endif
      #ifdef SWAY
      float high = smoothstep(.3, 5., transformed.y), w = time * 1.3 + transformed.x * .35 + transformed.z * .28; transformed.xz += vec2(sin(w) + .5 * sin(w * 2.3 + transformed.y), cos(w * .8)) * .035 * high;
      #ifdef CARD
      transformed += normal * sin(time * 3.1 + transformed.x * 7. + transformed.y * 9.) * .016 * uv.y;
      #endif
      #endif
      vSpot = transformed;`);
    s.fragmentShader = `
    #ifdef HOOPS
    varying float vHoop;
    #endif
    uniform sampler2D map2, open, relief; uniform vec3 sun, sunColor, horizon; uniform float glow; varying vec3 vSpot, vNormal2; varying vec4 vPaint; varying vec2 vAt;
    vec3 scan(vec3 t) { t *= 2.; return t * t; }
    #ifdef FLOOR
    uniform sampler2D concrete, concreteRelief, mat, matRelief, grass, grassRelief;
    #endif
    ${SHADOW}\n` + s.fragmentShader.replace('#include <color_fragment>', `
      vec3 n = normalize(vNormal2), albedo = pow(vPaint.rgb, vec3(2.2)); float up = vPaint.a, rough = roughness, metal = metalness;
      #ifdef CARD
      vec4 leaf = texture2D(map2, vAt); if (leaf.a < .45) discard; albedo *= leaf.r * 2.1;
      #elif defined(FLOOR)
      albedo = texture2D(map2, vAt).rgb; up = texture2D(open, vAt).r;
      #elif defined(MAP)
      ${l.dye ? `albedo = mix(albedo, vec3(${l.dye}), .55);` : ''}       // fired clay is browner than the model's paint
      vec2 at = vAt * ${(l.tile || 1).toFixed(2)}; albedo *= mix(vec3(1.), scan(texture2D(map2, at).rgb), ${(l.keep || 1).toFixed(2)});
      #ifdef BUMP
      vec3 t = texture2D(relief, at).rgb, side = abs(n), u = side.x > side.y && side.x > side.z ? vec3(0., 0., -1.) : vec3(-1., 0., 0.), v = side.y > side.x && side.y > side.z ? vec3(0., 0., -1.) : vec3(0., 1., 0.); vec2 slope = (t.rg * 2. - 1.) * ${(l.bump || 0).toFixed(2)}; n = normalize(n + u * slope.x + v * slope.y); rough = clamp(rough + (t.b - ${(l.mean || .5).toFixed(2)}) * .8, .3, 1.);
      #endif
      #endif
      albedo *= ${(l.dim || 1).toFixed(2)};
      #ifdef FLOOR
      vec3 raw = albedo; vec2 dx = dFdx(vSpot.xz), dy = dFdy(vSpot.xz); float lawn = smoothstep(1., 1.12, raw.g / max(raw.r, .01)) * smoothstep(1.05, 1.3, raw.g / max(raw.b, .01)), paintwork = 0., onMat = 0.;
      #ifdef NEAR
      // Paint is smoother than the concrete under it. The picture's own colours say where it is: blue, green, yellow and white.
      float court = step(abs(vSpot.x), 6.5) * step(vSpot.z, 2.8) * step(-22.65, vSpot.z); onMat = step(abs(vSpot.x), 1.36) * step(vSpot.z, 1.25) * step(-21.37, vSpot.z); lawn *= 1. - court;
      paintwork = court * max(smoothstep(.55, .68, raw.b), (1. - onMat) * max(smoothstep(1.04, 1.22, raw.g / max(raw.r, .01)), 1. - smoothstep(.2, .45, raw.b / max(raw.r, .01))));
      #endif
      // One scan for each spot. The slopes of the position are worked out beforehand, so choosing between them leaves no seams.
      vec3 t = vec3(.5, .5, 0.); float mean = 0.;
      if (onMat > .5) {
        vec2 p = vSpot.xz * 1.25; vec3 flatter = mix(texture2D(map2, vAt, 3.).rgb, raw, paintwork); albedo = flatter * mix(scan(textureGrad(mat, p, dx * 1.25, dy * 1.25).rgb), vec3(1.), .5 * paintwork);
      #ifdef RICH
        t = textureGrad(matRelief, p, dx * 1.25, dy * 1.25).rgb; mean = .58;
      #endif
        rough = mix(.95, .7, paintwork);
      } else if (lawn > .5) {
        vec2 p = vSpot.xz * .5; albedo = raw * vec3(.5, .56, .42) * scan(textureGrad(grass, p, dx * .5, dy * .5).rgb) * (.7 + .6 * textureGrad(grass, p.yx * .13, dx.yx * .065, dy.yx * .065).g);
      #ifdef RICH
        t = textureGrad(grassRelief, p, dx * .5, dy * .5).rgb; mean = .69;
      #endif
        rough = .95;
      } else {       // the second, larger copy breaks up the repeat
        vec2 p = vSpot.xz * .5; vec3 near = scan(textureGrad(concrete, p, dx * .5, dy * .5).rgb), wide = scan(textureGrad(concrete, p.yx * .23 + .37, dx.yx * .115, dy.yx * .115).rgb); albedo = raw * .84 * mix(mix(vec3(1.), near, .38) * mix(vec3(1.), wide, .28), vec3(1.), .5 * paintwork);
      #ifdef RICH
        t = textureGrad(concreteRelief, p, dx * .5, dy * .5).rgb; mean = .52;
      #endif
        rough = mix(rough, .45, paintwork);
      }
      #ifdef RICH
      vec2 slope = (t.rg * 2. - 1.) * 1.2 * (1. - .5 * paintwork); n = normalize(vec3(slope.x, 1., slope.y)); rough = clamp(rough + (t.b - mean) * .8, .3, 1.);
      #endif
      #endif
      #ifdef HOOPS
      if (vHoop > .2) {       // .5: a painted board. 1: a steel post or rim
        float scuff = .5;
      #ifdef RICH
        vec3 s = texture2D(relief, (abs(n.z) > .6 ? vSpot.xy : abs(n.y) > .6 ? vSpot.xz : vSpot.zy) * .8).rgb; scuff = s.b - .41;
      #endif
        rough = clamp((vHoop > .75 ? .42 : .3) + (.5 - scuff) * .5, .2, .8); metal = vHoop > .75 ? .45 : 0.;
      }
      #endif
      #ifdef GLASS
      albedo *= .35;
      #endif
      diffuseColor.rgb = albedo;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      // The model's normals are right whichever way a face is wound.
      .replace('#include <normal_fragment_maps>', `
      float inSun = dot(n, sun) > 0. ? sunlit(vSpot, normalize(vNormal2)) : 0.;
      #ifdef SWAY
      inSun = sunlit(vSpot, sun * 3.); totalEmissiveRadiance += albedo * vec3(1.1, 1.25, .5) * pow(max(dot(normalize(vSpot - cameraPosition), sun), 0.), 3.) * .7 * sunColor * inSun; n = normalize(n * .6 + sun * .5);       // light comes through leaves
      #endif
      normal = normalize((viewMatrix * vec4(n, 0.)).xyz);`)
      // Each spot knows how much sky it sees, which is better than guessing from the way it faces.
      .replace('#include <lights_fragment_begin>', SUNLIGHT.replace('getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )', 'mix( hemisphereLights[ i ].groundColor * ( .55 + .45 * up ), hemisphereLights[ i ].skyColor, up )'))
      .replace('#include <lights_fragment_maps>', MIRROR).replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= .15 + .85 * up;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, horizon * .85, (1. - exp(-distance(cameraPosition, vSpot) * .0022)) * (.7 + .5 * glow));\n#include <opaque_fragment>');
  };
  return m;
}
// disc: the sun itself. The environment map leaves it out, because the sun light already makes that highlight.
function heavens(disc) {
  return new THREE.ShaderMaterial({uniforms: U, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); }', fragmentShader: `
    uniform sampler2D cloud; uniform vec3 skyColor; uniform float time; varying vec3 vWay; ${SKY}
    void main() {
      vec3 d = normalize(vWay), c = heaven(d); float up = max(d.y, 0.), near = max(dot(d, sun), 0.);
      ${disc ? 'c += sunColor * smoothstep(.99955, .9998, dot(d, sun)) * 14.;' : ''}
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
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x1, y, z0, x0, y, z1, x1, y, z1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 2, 1, 1, 2, 3]); return still(new THREE.Mesh(g, material));
}

export class Court {
  constructor(scene, {data, maps}, info, quality) {
    const W = info.stride, buffer = data.court, floats = new THREE.InterleavedBuffer(new Float32Array(buffer, 0, info.points * W / 4), W / 4), signed = new THREE.InterleavedBuffer(new Int8Array(buffer, 0, info.points * W), W), bytes = new THREE.InterleavedBuffer(new Uint8Array(buffer, 0, info.points * W), W), g = new THREE.BufferGeometry(), [corners, order] = info.blockers, start = info.points * W;
    for (const t of Object.values(maps)) t.anisotropy = quality.sharp;
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(floats, 3, 0)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(floats, 2, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(signed, 3, 20, true)); g.setAttribute('paint', new THREE.InterleavedBufferAttribute(bytes, 4, 24, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, start, info.indices), 1));
    markHoops(floats, bytes, info); g.setAttribute('hoop', new THREE.InterleavedBufferAttribute(bytes, 1, 23, true));
    U.cloud.value = maps.cloud; this.back = []; this.glass = [];
    const materials = info.parts.map((p, i) => { g.addGroup(p.start, p.count, i); const m = campus(p.kind, maps, quality); if (p.kind === 'glass') this.glass.push(m); if (p.back) this.back.push(m); return m; });
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -20), 120); const all = still(new THREE.Mesh(g, materials)); all.receiveShadow = !!quality.soft; scene.add(all);
    const floor = slab(info.near, .002, campus('plain', maps, quality, {floor: maps.floor, near: true, open: maps.floorSky, rough: .88})); floor.receiveShadow = true; scene.add(floor, slab(info.far, -.2, campus('plain', maps, quality, {floor: maps.ground, open: maps.groundSky, rough: .95})));
    const sky = still(new THREE.Mesh(new THREE.SphereGeometry(170, 32, 20, 0, Math.PI * 2, 0, Math.PI * .54), heavens(true))); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
    this.scene = scene; this.reflect = !!quality.relief; this.dome = new THREE.Scene(); const dome = new THREE.Mesh(sky.geometry, heavens(false)); dome.frustumCulled = false; this.dome.add(dome); this.dome.background = new THREE.Color();
    // The campus as the sun sees it: everything that blocks light, and the leaves.
    this.casters = new THREE.Scene(); this.casters.matrixWorldAutoUpdate = false; const solid = depth(), b = new THREE.BufferGeometry(), at = start + info.indices * 4; b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buffer, at, corners * 3), 3)); b.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, at + corners * 12, order), 1)); const add = (geometry, m) => { const o = new THREE.Mesh(geometry, m); o.frustumCulled = false; this.casters.add(o); }; add(b, solid);
    for (const p of info.parts) if (p.kind === 'leaf' || p.kind === 'foliage') { const part = new THREE.BufferGeometry(); part.setAttribute('position', g.attributes.position); part.setAttribute('uv', g.attributes.uv); part.setIndex(g.index); part.setDrawRange(p.start, p.count); add(part, p.kind === 'leaf' ? this.leafDepth ??= depth(maps.leaf) : solid); }
    this.depth = new THREE.WebGLRenderTarget(quality.sun, quality.sun, {minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter}); this.eye = new THREE.OrthographicCamera(-33, 33, 33, -33, 1, 130); U.sunDepth.value = this.depth.texture; U.sunSize.value = quality.sun;
    this.near = info.near;
    // Wire netting as one see-through picture.
    this.tinted = []; const N = 32, dots = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (x + y) % 16, c = (x - y + 32) % 16, wire = Math.min(a, 16 - a, c, 16 - c) < 1; dots.set([120, 124, 124, wire ? 200 : 0], (y * N + x) * 4); }
    const wire = new THREE.DataTexture(dots, N, N); wire.colorSpace = THREE.SRGBColorSpace; wire.wrapS = wire.wrapT = THREE.RepeatWrapping; wire.generateMipmaps = true; wire.minFilter = THREE.LinearMipmapLinearFilter; wire.magFilter = THREE.LinearFilter; wire.needsUpdate = true;
    for (const behind of [false, true]) {
      const p = [], u = [], ix = []; for (const {a, b: c} of info.nets) { if (a[1] > .9 !== behind) continue; const l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = p.length / 3; p.push(a[0], .3, a[1], c[0], .3, c[1], a[0], 4.2, a[1], c[0], 4.2, c[1]); u.push(0, 0, l * 5, 0, 0, 19, l * 5, 19); ix.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
      const n = new THREE.BufferGeometry(); n.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); n.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); n.setIndex(ix); const m = new THREE.MeshBasicMaterial({map: wire, transparent: true, depthWrite: false, side: THREE.DoubleSide}); this.tinted.push(m); scene.add(still(new THREE.Mesh(n, m))); if (behind) this.back.push(m);
    }
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2 * COURT.side, 8), lit(new THREE.MeshLambertMaterial({color: '#fffdf4'}))); rope.rotation.z = Math.PI / 2; rope.position.set(0, .06, -COURT.front); scene.add(still(rope));
    const sun = this.sun = new THREE.DirectionalLight(); sun.castShadow = true; sun.shadow.mapSize.setScalar(quality.shade); sun.shadow.normalBias = .02; sun.shadow.bias = -.0006; sun.shadow.camera.up.set(0, 0, -1); sun.target.position.set((this.near[0] + this.near[1]) / 2, 0, (this.near[2] + this.near[3]) / 2);
    this.open = new THREE.HemisphereLight(); scene.add(sun, sun.target, this.open); this.at(15);
  }
  // Sets the hour. The campus's shadow picture follows at the next frame.
  at(hour) {
    if (this.hour === hour) return; this.hour = hour; const l = this.now = lightAt(hour), [sx, sy, sz] = l.shadow, [x0, x1, z0, z1] = this.near; U.sun.value.set(...l.sun); for (const k of ['sunColor', 'zenith', 'horizon', 'bounce']) U[k].value.copy(color(l[k])); U.skyColor.value.copy(color(l.sky)); U.glow.value = l.glow;
    this.sun.position.set(sx, sy, sz).multiplyScalar(40).add(this.sun.target.position); this.dome.background.copy(color(l.bounce)); this.sun.color.copy(color(l.sunColor)); this.sun.intensity = Math.PI; this.open.color.copy(color(l.sky)); this.open.groundColor.copy(color(l.bounce)); this.open.intensity = Math.PI; for (const m of this.tinted) { m.color.copy(color(l.sky.map((v, i) => v * .8 + l.sunColor[i] * .25))); if (m.userData.dye) m.color.multiply(m.userData.dye); }
    // The sun's shadow map is wrapped tightly round the court floor and the bodies standing on it.
    const c = this.sun.shadow.camera, box = new THREE.Box3(), p = new THREE.Vector3(); c.position.copy(this.sun.position); c.lookAt(this.sun.target.position); c.updateMatrixWorld(); for (const x of [x0, x1]) for (const y of [0, 2]) for (const z of [z0, z1]) box.expandByPoint(p.set(x, y, z).applyMatrix4(c.matrixWorldInverse));
    c.left = box.min.x; c.right = box.max.x; c.bottom = box.min.y; c.top = box.max.y; c.near = 1; c.far = 1 - box.min.z; c.updateProjectionMatrix();
    const e = this.eye; e.position.set(2 + sx * 65, 2 + sy * 65, -13 + sz * 65); e.up.set(0, 0, -1); e.lookAt(2, 2, -13); e.updateMatrixWorld(); U.sunMatrix.value.multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse); this.stale = true;
  }
  // What has to be redrawn before the picture itself: nothing, unless the sun has moved.
  prepare(renderer, time) {
    U.time.value = time % 3600; renderer.toneMappingExposure = this.now.exposure; if (!this.stale) return; this.stale = false;
    const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(this.depth); renderer.setClearColor('#ffffff', 1); renderer.clear(); renderer.render(this.casters, this.eye); renderer.setRenderTarget(null); renderer.toneMapping = tone;
    if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return;       // an old phone goes without reflections
    const old = this.env; this.env = (this.baker ??= new THREE.PMREMGenerator(renderer)).fromScene(this.dome, 0, .1, 200); if (this.reflect) this.scene.environment = this.env.texture; for (const m of this.glass) m.envMap = this.env.texture; old?.dispose();
  }
  dispose() { this.depth.dispose(); this.env?.dispose(); this.baker?.dispose(); }
}
// Writes into a spare byte of each corner whether it belongs to a backboard (.5) or to a post or rim (1).
function markHoops(floats, bytes, {walls, rims}) {
  const boards = walls.filter(w => w.kind === 'board'), posts = walls.filter(w => w.kind === 'post'), P = floats.array, F = floats.stride, B = bytes.stride;
  for (let i = 0; i < floats.count; i++) {
    const x = P[i * F], y = P[i * F + 1], z = P[i * F + 2]; if (Math.abs(x) > 1.1 || y < .1 || y > 4.1) continue;
    const flat = boards.some(b => Math.abs(z - b.a[1]) < .12 && y > b.bottom - .1), k = boards.findIndex((b, n) => z > Math.min(b.a[1], posts[n].a[1], rims[n].at[2]) - .35 && z < Math.max(b.a[1], posts[n].a[1], rims[n].at[2]) + .35);
    if (k < 0) continue; const net = y < rims[k].at[1] - .05 && Math.hypot(x - rims[k].at[0], z - rims[k].at[2]) < rims[k].r + .04; bytes.array[i * B + 23] = net ? 0 : flat ? 128 : 255;
  }
}

// A round spot that fades to its edge.
function softSpot() {
  const N = 32, px = new Uint8Array(N * N * 4).fill(255); for (let i = 0; i < N * N; i++) { const r = Math.hypot(i % N - 15.5, Math.floor(i / N) - 15.5) / 15.5; px[i * 4 + 3] = 255 * Math.max(0, 1 - r) ** 1.6; } const map = new THREE.DataTexture(px, N, N); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true; return map;
}
// The ball's shadow straight below it: small and dark on the ground, wide and faint high up, so the eye can judge its height.
export const ballShadow = height => { const h = Math.max(0, height - BALL.radius); return {size: Math.min(1.1, .17 + h * .13), dark: .9 / (1 + h * .7)}; };

// Soft darkness where feet and the ball meet the ground, whatever the sun does.
export class Contact {
  constructor(scene, count) {
    const map = softSpot();
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({map, color: 0, transparent: true, opacity: .5, depthWrite: false}), count); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.m = new THREE.Matrix4(); this.n = 0; scene.add(this.mesh);
    this.spot = new THREE.Mesh(this.mesh.geometry, this.mesh.material.clone()); this.spot.renderOrder = 1; scene.add(this.spot);
  }
  begin() { this.n = 0; this.spot.visible = false; }
  ball(p, floor) { const {size, dark} = ballShadow(p[1] - floor); this.spot.visible = true; this.spot.position.set(p[0], floor + .01, p[2]); this.spot.scale.set(size, 1, size); this.spot.material.opacity = dark; }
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

const TRAIL = 12, DUST = 24, LAST = .75;       // LAST: how long dust hangs, in seconds
const LEATHER = surface(64, (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI * 2; return .5 + .2 * Math.sin(a * 9 + 2 * Math.sin(b * 5)) * Math.sin(b * 8 + 2 * Math.sin(a * 4)) + .16 * Math.sin(a * 3 + b * 2) * Math.sin(b * 3 - a); }, {bump: .9, repeat: [3, 2], low: .72});
export class Ball {
  constructor(scene) {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL.radius, 16, 12), lit(new THREE.MeshStandardMaterial({color: '#c4191f', emissive: '#2a0204', roughness: .42, ...LEATHER}))); this.mesh.add(new THREE.Mesh(new THREE.TorusGeometry(BALL.radius, .0028, 4, 22), lit(new THREE.MeshStandardMaterial({color: '#f3ead2', roughness: .85})))); scene.add(live(this.mesh));
    this.trail = new THREE.InstancedMesh(new THREE.SphereGeometry(BALL.radius * .8, 6, 5), new THREE.MeshBasicMaterial({color: '#ffe3c0', transparent: true, opacity: .2, depthWrite: false}), TRAIL); this.trail.frustumCulled = false; scene.add(this.trail); this.path = new Float32Array(TRAIL * 3); this.m = new THREE.Matrix4(); this.turn = new THREE.Quaternion(); this.axis = new THREE.Vector3();
    const g = new THREE.BufferGeometry(); this.dust = new Float32Array(DUST * 3); this.fly = new Float32Array(DUST * 3); g.setAttribute('position', new THREE.BufferAttribute(this.dust, 3)); this.puffs = new THREE.Points(g, new THREE.PointsMaterial({map: softSpot(), size: .07, transparent: true, opacity: 0, depthWrite: false})); this.puffs.frustumCulled = false; this.puffs.visible = false; this.puffs.material.userData.dye = new THREE.Color('#d9c3a0'); scene.add(this.puffs);
  }
  clear() { this.n = 0; this.trail.count = 0; }
  // Dust off the ground: low and wide, more of it when the ball lands harder.
  puff(at, force) {
    const hard = Math.min(1, force / 7); for (let i = 0; i < DUST; i++) { const a = i * 2.4, s = (.35 + i % 5 * .2) * hard; this.dust.set([at[0], at[1] - BALL.radius + .03, at[2]], i * 3); this.fly.set([Math.cos(a) * s, (.25 + i % 4 * .22) * hard, Math.sin(a) * s], i * 3); }
    this.age = 0; this.thick = .2 + .3 * hard; this.puffs.visible = true;
  }
  place(p, spin, dt, eye, moving) {
    const m = this.mesh; m.position.set(p[0], p[1], p[2]); m.scale.setScalar(moving ? 1 + Math.max(0, m.position.distanceTo(eye) - 8) * .05 : 1);       // a little bigger far away, or a phone shows two pixels
    if (spin) { const s = Math.hypot(spin[0], spin[1], spin[2]); if (s > .1) m.quaternion.premultiply(this.turn.setFromAxisAngle(this.axis.set(spin[0] / s, spin[1] / s, spin[2] / s), s * dt)); }
    if (moving) { this.path.copyWithin(3, 0, (TRAIL - 1) * 3); this.path[0] = p[0]; this.path[1] = p[1]; this.path[2] = p[2]; this.n = Math.min(TRAIL, this.n + 1); for (let i = 0; i < this.n; i++) { const k = m.scale.x * (1 - i / TRAIL); this.m.makeScale(k, k, k).setPosition(this.path[i * 3], this.path[i * 3 + 1], this.path[i * 3 + 2]); this.trail.setMatrixAt(i, this.m); } this.trail.instanceMatrix.needsUpdate = true; this.trail.count = this.n; }
    if (this.puffs.visible) {
      this.age += dt; const o = this.puffs.material, k = this.age / LAST, slow = Math.exp(-dt * 2.5); if (k >= 1) this.puffs.visible = false; o.opacity = this.thick * Math.max(0, 1 - k) ** 1.5; o.size = .05 + .2 * Math.sqrt(k);
      for (let i = 0; i < DUST * 3; i++) { this.fly[i] *= slow; this.dust[i] += this.fly[i] * dt; } this.puffs.geometry.attributes.position.needsUpdate = true;
    }
  }
}
