// Court, sky, wickets, ball and shadows. The model stores each spot's colour and how much sky it sees (tools/export_court.py).
// The sun is added here. The campus's own shadow picture is drawn again only when the sun has moved; the sun light's shadow map
// covers just the court and follows the players, the bat and the ball. The live sky is baked into an environment map for reflections.
import * as THREE from 'three';
import {BALL, COURT, PADS, STUMPS} from './config.js';
import {lightAt} from './light.js';
import {Timber} from './wicket.js';

export const live = o => { o.traverse(m => { m.castShadow = m.receiveShadow = true; }); return o; };       // what moves
export const still = o => { o.updateMatrix(); o.matrixAutoUpdate = false; return o; };
// How the camera answers to light. AgX lets bright colours pale the way film does, where the usual ACES curve turns skin orange and cloth neon. It comes out flat, so some contrast goes back in.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
  color = AgXToneMapping( color ); float light = dot( color, vec3( .2126, .7152, .0722 ) ); return clamp( mix( vec3( light ), color, 1.22 ) * pow( max( light, 1e-4 ) / .2, .3 ), 0., 1. );
}`);
const color = v => new THREE.Color(v[0], v[1], v[2]);

// One set of values for everything that is lit.
const U = {sun: {value: new THREE.Vector3(0, 1, 0)}, sunColor: {value: new THREE.Color()}, skyColor: {value: new THREE.Color()}, bounce: {value: new THREE.Color()}, zenith: {value: new THREE.Color()}, horizon: {value: new THREE.Color()}, glow: {value: 0}, time: {value: 0}, sunMatrix: {value: new THREE.Matrix4()}, sunDepth: {value: null}, sunSize: {value: 2048}, soften: {value: 1.1}, cloud: {value: null}, heaven: {value: null}, floorSky: {value: null}, courtAt: {value: new THREE.Vector4()}};
const SHADOW = `
uniform mat4 sunMatrix; uniform sampler2D sunDepth; uniform float sunSize, soften;
float under(vec2 at, float d) { return step(d, dot(texture2D(sunDepth, at).rgb, vec3(1., 1. / 255., 1. / 65025.))); }
float patch4(vec2 at, float d) { vec2 t = at * sunSize - .5, f = fract(t); t = (floor(t) + .5) / sunSize; float e = 1. / sunSize; return mix(mix(under(t, d), under(t + vec2(e, 0.), d), f.x), mix(under(t + vec2(0., e), d), under(t + e, d), f.x), f.y); }
float sunlit(vec3 p, vec3 n) {
  vec3 q = (sunMatrix * vec4(p + n * 180. / sunSize, 1.)).xyz * .5 + .5; vec2 edge = min(q.xy, 1. - q.xy); if (min(edge.x, edge.y) < .004 || q.z > .998) return 1.; float d = q.z - .0005;
#ifdef SOFT
  float e = soften / sunSize; return .25 * (patch4(q.xy + vec2(-e, -e), d) + patch4(q.xy + vec2(e, -e), d) + patch4(q.xy + vec2(-e, e), d) + patch4(q.xy + vec2(e, e), d));
#else
  return patch4(q.xy, d);
#endif
}`;
const SKY = `
uniform vec3 sun, sunColor, zenith, horizon; uniform float glow;
vec3 clear(vec3 d) { float up = max(d.y, 0.), near = max(dot(d, sun), 0.); vec3 c = mix(horizon, zenith, pow(up, .42)); return c + sunColor * (.10 * pow(near, 6.) + .22 * pow(near, 48.)) * (.35 + glow); }
// A photographed sky (tools/pack_nature.py), turned so that its sun stands where ours does. When the sun is low the photo only says where the clouds are, and they take the hour's own light.
uniform sampler2D heaven; uniform vec3 skyColor;
vec3 photo(vec3 d) {
  vec3 p = textureLod(heaven, vec2(.5 + (atan(d.x, -d.z) - atan(sun.x, -sun.z)) / 6.2831853, 1. - asin(clamp(d.y, .004, .996)) / 1.5707963), 0.).rgb; p *= p * 2.; if (glow < .01) return p * 1.35;
  float light = dot(p, vec3(.2126, .7152, .0722)), near = max(dot(d, sun), 0.); vec3 cloudy = (skyColor * .5 + horizon * .35 + sunColor * (.16 + .5 * pow(near, 5.))) * (.35 + .75 * min(light, 1.2));
  return mix(p * 1.35, mix(clear(d), cloudy, smoothstep(.5, .86, p.r / max(p.b, .01)) * smoothstep(.0, .1, d.y)), smoothstep(0., .6, glow));
}`;

// The hemisphere light already fills the shade, so the environment map only adds reflections. That also saves a lookup.
const MIRROR = `
#if defined( USE_ENVMAP ) && defined( STANDARD )
radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
#endif`;
const SUNLIGHT = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= inSun;');

// Light from all round for whatever stands on the court. Half of it comes off the ground beside it, so that spot decides: sunlit concrete throws light up, a building's shade doesn't, and the mat's is browner.
const AROUND = `
uniform vec3 skyColor; uniform sampler2D floorSky; uniform vec4 courtAt;
vec3 around(HemisphereLight h, vec3 n) {
  vec3 w = inverseTransformDirection(n, viewMatrix); vec2 to = vSpot.xz + w.xz * (.2 + .5 * clamp(vSpot.y, 0., 2.)); float open = texture2D(floorSky, clamp((to - courtAt.xy) * courtAt.zw, .01, .99)).r;
  vec3 paint = abs(to.x) < 1.36 && to.y < 1.25 && to.y > -21.37 ? vec3(.155, .118, .082) : vec3(.15, .14, .122);
  return mix(PI * (skyColor * .22 * open + sunColor * paint * sunlit(vec3(to.x, .02, to.y), vec3(0., 1., 0.))), h.skyColor * mix(open, 1., max(w.y, 0.)), .5 + .5 * w.y);
}`;
// Gives three's own materials the campus's shadows and, on Lambert ones, a shine. gloss: 0 to 1.
// packed: the normal map keeps slopes in red and green and roughness in blue. model: a body's relief picture. Its corners say what each spot is (see rig.js), and that sets how it takes the light.
const ROUGH = 'kind < .5 ? .9 : kind < 1.5 ? .5 : kind < 2.5 ? .55 : kind < 3.5 ? .1 : kind < 4.5 ? .62 : clamp(1.02 - vGloss, .16, .95)';
const BUMP = `
#ifdef USE_NORMALMAP_TANGENTSPACE
vec3 bump = vec3((cut.rg * 2. - 1.) * normalScale, 0.); bump.z = sqrt(max(1. - dot(bump.xy, bump.xy), .05)); normal = normalize(tbn * bump);
#endif`;
export function lit(m, {gloss = 0, model = null, packed = false, soft = false, fine = false} = {}) {
  if (fine && model) m.alphaToCoverage = true;
  m.onBeforeCompile = s => {
    for (const k of ['sunMatrix', 'sunDepth', 'sunSize', 'soften', 'sunColor', 'glow', 'skyColor', 'floorSky', 'courtAt', 'cloud']) s.uniforms[k] = U[k]; if (model) s.uniforms.relief = {value: model};
    s.vertexShader = `varying vec3 vSpot; varying float vGloss; ${model ? 'attribute float gloss;' : ''}\n` + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\nvec4 spot = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nspot = instanceMatrix * spot;\n#endif\nvSpot = (modelMatrix * spot).xyz; vGloss = ${model ? 'gloss' : gloss.toFixed(2)};`);
    if (model) { s.uniforms.time = U.time; s.vertexShader = 'uniform float time; varying vec3 vRest;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = position;\nif (gloss < .002) transformed += normal * (sin(position.y * 31. + time * 5.3) * sin(position.x * 27. - time * 3.9 + position.z * 19.) + .5 * sin(position.y * 13. - time * 8.)) * .0024 * smoothstep(.85, 1.02, position.y) * (1. - smoothstep(1.3, 1.42, position.y));       // the loose lower half of a shirt stirs in the wind`); }
    let f = s.fragmentShader.replace('#include <lights_fragment_begin>', SUNLIGHT + (model ? `
      if (isSkin) { float nl = dot(normal, directionalLights[0].direction); reflectedLight.directDiffuse += directionalLights[0].color * inSun * max((nl + .3) / 1.3 * smoothstep(-.3, .1, nl) - max(nl, 0.), 0.) * vec3(.12, .045, .03) * diffuseColor.rgb; }       // light bleeds red through skin at the edge of shade` : '')).replace('#include <lights_fragment_maps>', MIRROR);
    if (packed) f = f.replace('#include <roughnessmap_fragment>', 'vec3 cut = texture2D(normalMap, vNormalMapUv).rgb; float roughnessFactor = cut.b;').replace('#include <normal_fragment_maps>', BUMP);
    if (model) f = f.replace('#include <color_fragment>', `
      float kind = vGloss * 255.; bool isSkin = kind > .5 && kind < 1.5; vec4 cut = texture2D(relief, vMapUv);
      if (kind > 1.5 && kind < 2.5) { diffuseColor.a = smoothstep(.22, .62, cut.b); if (diffuseColor.a < .3) discard; }
      diffuseColor.rgb *= vColor.rgb * vColor.rgb;       // kit colours are stored the way screens show them
      if (kind < .5) { float ink = clamp((.96 - cut.b) * 2.9, 0., 1.), light = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)); diffuseColor.rgb = mix(diffuseColor.rgb, light > .35 ? vec3(.01, .03, .09) : vec3(.8), ink); diffuseColor.rgb = mix(vec3(light), diffuseColor.rgb, .72) * .93 + .014; }       // the number. Dyed polyester is never as pure as a colour on a screen, nor as black
      float hairy = isSkin ? smoothstep(.1, .8, 1. - cut.b) : 0.; if (isSkin) { float light = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)); diffuseColor.rgb = mix(vec3(light), diffuseColor.rgb, .9); }
      if (kind < .5 || kind > 3.5) {       // worn for an afternoon: uneven cloth, dust from the knees down, scuffs on pads and shoes
        vec2 on = vec2(vRest.x + vRest.z * .7, vRest.y); float patchy = texture2D(cloud, on * 1.1).r, fine = texture2D(cloud, on.yx * 4.3).r; diffuseColor.rgb *= kind < .5 ? .8 + .26 * patchy + .14 * fine : .97 + .06 * fine;
        float dust = smoothstep(.62, .08, vRest.y) * smoothstep(.3, .75, patchy * .5 + fine * .5) * .32 + (kind > 15. ? .1 * smoothstep(.5, .85, fine) : 0.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .25, .18), dust);
      }
      diffuseColor.rgb *= 1. + .5 * glow * exp(-14. * dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)));       // dark cloth is lifted when the sun is low, or navy turns black`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${ROUGH}; if (isSkin) roughnessFactor = mix(.56, .86, hairy);`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif (kind < .5 || hairy > .5) material.specularColor *= .3;       // cloth scatters light, it does not mirror it')
      .replace('#include <normal_fragment_maps>', BUMP);
    if (m.isMeshStandardMaterial) f = f.replace('#include <lights_pars_begin>', `#include <lights_pars_begin>${AROUND}`).replace('getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )', 'around( hemisphereLights[ i ], geometryNormal )');
    s.fragmentShader = `${soft ? '#define SOFT\n' : ''}${model ? 'varying vec3 vRest; uniform sampler2D cloud;\n' : ''}varying vec3 vSpot; varying float vGloss; uniform vec3 sunColor; uniform float glow; uniform sampler2D relief;\n${SHADOW}\n` + f.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nfloat inSun = sunlit(vSpot, vec3(0., .3, 0.));').replace('#include <opaque_fragment>', `
      #if NUM_DIR_LIGHTS > 0 && !defined( STANDARD )
      { vec3 v = normalize(vViewPosition), l = directionalLights[0].direction, h = normalize(v + l); float shine = ${model ? `1. - (${ROUGH})` : 'vGloss'}, tight = mix(10., 130., shine), edge = pow(1. - max(dot(normal, v), 0.), 4.); outgoingLight += sunColor * inSun * max(dot(normal, l), 0.) * pow(max(dot(normal, h), 0.), tight) * shine * .8 + reflectedLight.indirectDiffuse * edge * (.35 + shine); }
      #elif defined( STANDARD )
      ${model ? 'if (kind < .5) outgoingLight += (reflectedLight.indirectDiffuse + .4 * reflectedLight.directDiffuse) * pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 3.) * .5;       // loose fibres catch light at the edge of cloth' : ''}
      #endif
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `lit${m.type}${gloss}${!!model}${packed}${soft}`; return m;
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

// A grid of points turned into a surface. at(u, v): u goes round, v from one edge to the other. spread(u, v): its place in the picture.
export function sheet(nu, nv, at, spread = (u, v) => [u, v]) {
  const p = [], q = [], ix = [], W = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...at(i / nu, j / nv)); q.push(...spread(i / nu, j / nv)); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; ix.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = g.attributes.normal.array; for (let j = 0; j <= nv; j++) { const a = j * W * 3, b = a + nu * 3; if (Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]) < 1e-6) { const s = [0, 1, 2].map(k => m[a + k] + m[b + k]), l = Math.hypot(...s) || 1; for (let k = 0; k < 3; k++) m[a + k] = m[b + k] = s[k] / l; } }       // closed all the way round: no crease where the ends meet
  return g;
}
const wave = v => Math.sin(v * Math.PI * 2);
export const GRAIN = surface(64, (u, v) => .55 + .25 * wave(5 * u + .12 * wave(v)) + .2 * wave(13 * u + .2 * wave(2 * v)), {bump: .35, repeat: [3, 1], low: .8});       // wood, whose grain runs down the piece

// The campus. Walls carry photo-scanned surfaces (tools/pack_scans.py), which only vary the paint underneath.
// look: rough, bump, mean (the scan's average roughness), tile (scans for each unit of the model's own mapping), keep (how much of the scan shows), sway (moves in the wind), card (a leaf), glass, floor (the flat pictures).
const LOOK = {plain: {rough: .72, scan: 'plaster', bump: .5, mean: .91, tile: 1.6, keep: .5}, plaster: {rough: .9, bump: 1, mean: .91, tile: .64}, brick: {rough: .85, bump: 1.3, mean: .8, tile: .36, dye: [.235, .1, .066]}, concrete: {rough: .85, bump: 1.2, mean: .52, tile: .82, keep: .5}, grass: {rough: .95, bump: 1, mean: .69, tile: .6, dim: .6}, stone: {rough: .88, bump: 1.3, mean: .83, tile: .82}, glass: {rough: .06, glass: true}, foliage: {rough: .9, sway: true, dim: .14}, leaf: {rough: .7, sway: true, card: true}};
function campus(kind, maps, quality, extra = {}) {
  const l = {...LOOK[kind], ...extra}, map = l.floor || maps[l.scan || kind], relief = maps[(l.scan || kind) + 'Relief'], m = new THREE.MeshStandardMaterial({side: THREE.DoubleSide, roughness: l.rough}), flags = {MAP: map, BUMP: quality.relief && l.bump && !l.floor, SWAY: l.sway, CARD: l.card, GLASS: l.glass, FLOOR: l.floor, NEAR: l.near, HOOPS: kind === 'plain' && !l.floor, SOFT: quality.soft, RICH: quality.relief};
  for (const k in flags) if (flags[k]) m.defines[k] = '';
  if (l.glass) m.envMapIntensity = 0;       // panes mirror the sky and the street by themselves, below
  const own = {map2: {value: map || null}, open: {value: l.open || maps.courtSky}, cloud: U.cloud, heaven: U.heaven, skyColor: U.skyColor, zenith: U.zenith, stone: {value: maps.stone}, stoneRelief: {value: maps.stoneRelief}, relief: {value: relief || null}};
  if (l.floor) for (const k of ['concrete', 'mat', 'grass']) { own[k] = {value: maps[k]}; own[k + 'Relief'] = {value: maps[k + 'Relief']}; }
  m.customProgramCacheKey = () => 'campus' + kind;
  m.onBeforeCompile = s => {
    for (const k of ['sun', 'sunColor', 'horizon', 'glow', 'time', 'sunMatrix', 'sunDepth', 'sunSize', 'soften']) s.uniforms[k] = U[k]; Object.assign(s.uniforms, own);
    s.vertexShader = `
    #ifndef FLOOR
    attribute vec4 paint; attribute vec2 room; varying vec2 vRoom;
    #endif
    #ifdef HOOPS
    attribute float hoop; varying float vHoop;
    #endif
    uniform float time; varying vec3 vSpot, vNormal2; varying vec4 vPaint; varying vec2 vAt; varying float vOne;
    ` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vAt = uv; vNormal2 = normal;
      #ifdef CARD
      float one = fract(sin(dot(floor(paint.rgb * 255. + .5) + floor(normal * 127. + .5), vec3(12.99, 78.23, 37.72))) * 437.58); vAt = (uv * .99 + .005 + vec2(floor(one * 2.), floor(fract(one * 7.) * 2.))) * .5; vOne = one;       // one of the four twigs
      #endif
      #ifdef FLOOR
      vPaint = vec4(1.);
      #else
      vPaint = paint; vRoom = room;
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
    #ifndef FLOOR
    varying vec2 vRoom;
    #endif
    uniform sampler2D map2, open, relief, cloud; varying vec3 vSpot, vNormal2; varying vec4 vPaint; varying vec2 vAt; varying float vOne;
    ${SKY}
    #ifdef HOOPS
    uniform sampler2D stone;
    #endif
    vec3 scan(vec3 t) { t *= 2.; return t * t; }
    #ifdef FLOOR
    uniform sampler2D concrete, concreteRelief, mat, matRelief, grass, grassRelief;
    #endif
    ${SHADOW}\n` + s.fragmentShader.replace('#include <color_fragment>', `
      vec3 mirrored = vec3(0.);
      vec3 n = normalize(vNormal2), albedo = pow(vPaint.rgb, vec3(2.2)); float up = vPaint.a, rough = roughness, metal = metalness;
      #if !defined(FLOOR) && !defined(SWAY)
      up *= texture2D(open, vRoom).r;       // the corners' own value is 1 wherever the picture knows better
      #endif
      #ifdef CARD
      vec4 leaf = texture2D(map2, vAt); vec2 fine = fwidth(vAt) * 1024.; if (leaf.a * (1. + .35 * max(0., log2(max(fine.x, fine.y)))) < .45) discard;       // far off the small copies of the picture thin out, and the crown would go bald
      albedo = mix(albedo, vec3(.085, .125, .035), .6) * (.7 + .6 * vOne) * leaf.rgb * 1.25;
      #elif defined(FLOOR)
      albedo = texture2D(map2, vAt).rgb; up = texture2D(open, vAt).r;
      #elif defined(MAP)
      ${l.dye ? `albedo = mix(albedo, vec3(${l.dye}), .55);` : ''}       // fired clay is browner than the model's paint
      vec2 at = vAt * ${(l.tile || 1).toFixed(2)}; albedo *= mix(vec3(1.), scan(texture2D(map2, at).rgb), ${(l.keep || 1).toFixed(2)});
      #ifdef BUMP
      vec3 t = texture2D(relief, at).rgb, side = abs(n), u = side.x > side.y && side.x > side.z ? vec3(0., 0., -1.) : vec3(-1., 0., 0.), v = side.y > side.x && side.y > side.z ? vec3(0., 0., -1.) : vec3(0., 1., 0.); vec2 slope = (t.rg * 2. - 1.) * ${(l.bump || 0).toFixed(2)}; n = normalize(n + u * slope.x + v * slope.y); rough = clamp(rough + (t.b - ${(l.mean || .5).toFixed(2)}) * .8, .3, 1.);
      #endif
      #ifdef SOFT
      if (abs(vNormal2.y) < .5) {       // years of rain: dark runs down the walls where the water finds its way, and mud splashed up the foot of them
        float h = abs(vNormal2.x) > .6 ? vSpot.z : vSpot.x, damp = texture2D(cloud, vec2(h, vSpot.y) * .045 + .3).r, run = smoothstep(.55, .85, texture2D(cloud, vec2(h * .31, vSpot.y * .011)).r) * smoothstep(.4, .75, damp), foot = exp(-max(vSpot.y, 0.) * 3.5) * (.35 + .8 * texture2D(cloud, vec2(h * .6, .2)).r);
        albedo *= mix(vec3(1.), vec3(.6, .575, .53), run * .8) * (.9 + .17 * damp); albedo = mix(albedo, vec3(.1, .078, .055), foot * .5); rough = min(1., rough + .1 * run);
      }
      #endif
      #endif
      albedo *= ${(l.dim || 1).toFixed(2)};
      #if !defined(FLOOR) && !defined(SWAY) && !defined(GLASS)
      { float light = dot(albedo, vec3(.2126, .7152, .0722)); albedo = mix(vec3(light), albedo, albedo.b > albedo.r * 2. ? .55 : .74) * .94; }       // years of sun and dust take the strength out of paint
      #endif
      #ifdef HOOPS
      if (vSpot.z > 8.9 && vSpot.z < 9.5 && albedo.g > albedo.r * 1.6) {       // the green wave is painted straight on to the rough stone wall
        vec3 rock = scan(texture2D(stone, vSpot.xy * .42).rgb); float worn = smoothstep(.42, .66, texture2D(cloud, vSpot.xy * .33).r * .6 + texture2D(cloud, vSpot.yx * 1.7).r * .4); albedo = mix(albedo * (.35 + .6 * rock), vec3(.2, .175, .145) * rock, .15 + .6 * worn);
      }
      #endif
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
      #ifdef SOFT
        // Feet polish the coir and grind dirt into it: where the batters take guard, where the bowlers land, and a fainter line between.
        vec2 q = vSpot.z > -10.06 ? vSpot.xz : vec2(-vSpot.x, -20.12 - vSpot.z); vec2 guard = (q - vec2(-.52, -1.05)) / vec2(.34, .5), stride = (vSpot.xz - vec2(.7, -19.1)) / vec2(.26, 1.1);
        float fine = texture2D(cloud, vSpot.xz * .55).r, wide = texture2D(cloud, vSpot.xz * .13 + .4).r, worn = clamp((exp(-dot(guard, guard)) + .8 * exp(-dot(stride, stride)) + .22 * exp(-vSpot.x * vSpot.x * 3.)) * (.25 + 1.3 * fine), 0., 1.);
        albedo *= (.84 + .28 * wide) * mix(vec3(1.), vec3(.5, .52, .55), worn); rough -= .18 * worn;
      #endif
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
      #ifdef SOFT
        float stain = texture2D(cloud, vSpot.xz * .085 + .17).r, spot = texture2D(cloud, vSpot.zx * .37).r; albedo *= mix(vec3(.74, .73, .7), vec3(1.07), smoothstep(.22, .7, stain * .7 + spot * .3)); rough -= .12 * smoothstep(.5, .25, stain);       // old water stains
      #endif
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
      // vPaint holds three numbers of this pane's own. No two panes sit quite flat, some have a curtain drawn behind them, and after sunset some have a lamp on.
      vec3 own = vPaint.rgb; float side = abs(n.x) > abs(n.z) ? vSpot.z : vSpot.x, fold = .5 + .5 * sin(side * 34. + 2.5 * sin(side * 6. + own.y * 20.)) * smoothstep(.12, .03, fwidth(side)), drawn = step(.66, own.x), lamp = step(.7, own.y) * smoothstep(.86, 1., glow);
      n = normalize(n + (own - .5) * .05 + .008 * sin(vSpot.yzx * 5. + own * 9.)); albedo = mix(vec3(.012, .015, .018), mix(vec3(.2, .165, .115), vec3(.1, .12, .11), step(.5, own.z)) * (.5 + .5 * fold), drawn);
      totalEmissiveRadiance += lamp * vec3(1., .6, .27) * mix(.34, .16 + .22 * fold, drawn);
      // What the pane mirrors: open sky above, and below it the houses and trees across the way.
      vec3 to = reflect(normalize(vSpot - cameraPosition), n); float turn = atan(to.x, -to.z), roofs = .1 + .34 * texture2D(cloud, vec2(floor(turn * 9.) * .137, .37)).r, block_ = texture2D(cloud, vec2(floor(turn * 9.) * .31, .71)).r;
      vec3 street = mix(vec3(.17, .12, .09), vec3(.24, .23, .2), block_) * (.55 + .9 * texture2D(cloud, vec2(turn * 2.3, to.y * 2.)).r) * (skyColor * .55 + sunColor * .2); mirrored = mix(street, photo(normalize(vec3(to.x, max(to.y, .02), to.z))), smoothstep(-.012, .012, to.y - roofs)) * min(1., .17 + 1.1 * pow(1. - abs(dot(normalize(cameraPosition - vSpot), n)), 4.)) * (.3 + .7 * up);
      #endif
      diffuseColor.rgb = albedo;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      // The model's normals are right whichever way a face is wound.
      .replace('#include <normal_fragment_maps>', `
      float inSun = dot(n, sun) > 0. ? sunlit(vSpot, normalize(vNormal2)) : 0.;
      #ifdef SWAY
      inSun = sunlit(vSpot, sun * 3.); totalEmissiveRadiance += albedo * vec3(1.1, 1.25, .45) * (.1 + .55 * pow(max(dot(normalize(vSpot - cameraPosition), sun), 0.), 3.)) * sunColor * inSun; n = normalize(n + sun * .25);       // light comes through leaves
      #endif
      normal = normalize((viewMatrix * vec4(n, 0.)).xyz);`)
      // Each spot knows how much sky it sees, which is better than guessing from the way it faces.
      .replace('#include <lights_fragment_begin>', SUNLIGHT.replace('getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )', 'mix( hemisphereLights[ i ].groundColor * ( .55 + .45 * up ), hemisphereLights[ i ].skyColor, up )'))
      .replace('#include <lights_fragment_maps>', MIRROR).replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= .15 + .85 * up;\n#ifdef SWAY\nreflectedLight.indirectSpecular *= .15; reflectedLight.directSpecular *= .3;\n#endif')
      .replace('#include <opaque_fragment>', 'outgoingLight += mirrored; outgoingLight = mix(outgoingLight, horizon * .85, (1. - exp(-distance(cameraPosition, vSpot) * .0022)) * (.7 + .5 * glow));\n#include <opaque_fragment>');
  };
  return m;
}
// disc: the sun itself. The environment map leaves it out, because the sun light already makes that highlight.
function heavens(disc) {
  return new THREE.ShaderMaterial({uniforms: U, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); }', fragmentShader: `
    uniform sampler2D cloud; varying vec3 vWay; ${SKY}
    float fine; float grain(vec2 at, float round_) { return textureLod(cloud, at, log2(82. * round_ * fine)).r; }       // round_: how often the picture repeats round the horizon, a whole number so that the ends meet
    // Sun on a hillside. Spurs run down from the crest, and the sun falls on one side of each.
    float slopes(vec3 d, float turn, float down, float round_, float row) {
      vec2 at = vec2(turn * round_ + (grain(vec2(turn * 5., row), 5.) - .5) * min(down, .07) * round_ * .35, row + down * round_ * .1), e = vec2(.006, 0.);
      float tilt = grain(at - e, round_) - grain(at + e, round_) + .6 * (grain(at * 3. - e, round_ * 3.) - grain(at * 3. + e, round_ * 3.));
      vec3 away = normalize(vec3(d.x, 0., d.z)); return max(dot(normalize(vec3(0., .65, 0.) - away * .75 + vec3(-away.z, 0., away.x) * tilt * 9.), sun), 0.);
    }
    void main() {
      vec3 d = normalize(vWay), c = photo(d); fine = max(length(fwidth(d)), .0004);
      ${disc ? 'c += sunColor * smoothstep(.99955, .9998, dot(d, sun)) * 14.;' : ''}
      // Hills round the valley, and on the north side the snow behind them. Distance turns them into the colour of the photographed sky just above.
      if (d.y < .24) {
        float turn = atan(d.x, -d.z) / 6.2831853, y = d.y, soft = max(fine, .0012), dusk = smoothstep(0., .6, glow);
        float back = .05 + .075 * grain(vec2(turn * 2., .13), 2.) + .03 * grain(vec2(turn * 9., .4), 9.) + .009 * grain(vec2(turn * 31., .7), 31.), front = .008 + .06 * grain(vec2(turn * 3., .63), 3.) + .018 * grain(vec2(turn * 14., .8), 14.) + .004 * grain(vec2(turn * 60., .3), 60.);
        float crag = grain(vec2(turn * 13., .21), 13.), snow = (.06 + .1 * grain(vec2(turn * 6., .52), 6.) + .05 * (1. - abs(crag * 2. - 1.)) + .016 * grain(vec2(turn * 47., .9), 47.)) * smoothstep(.35, .8, -d.z);
        vec3 p = textureLod(heaven, vec2(.5 + turn - atan(sun.x, -sun.z) / 6.2831853, .95), 5.).rgb, air = mix(p * p * 2.7 * vec3(.78, .96, 1.2), mix(horizon, zenith, .6) * vec3(.62, .74, .9) + sunColor * .04 * pow(max(dot(d, sun), 0.), 5.), dusk), day = skyColor * .6;
        float veil = smoothstep(.5, .86, c.r / max(c.b, .01)) * .8;       // the photo's own clouds drift in front of the snow
        float lit = slopes(d, turn, snow - y, 23., .37), rock = smoothstep(.56, .78, grain(vec2(turn * 41., y * 9.), 41.) + (snow - y) * .8) * .8;
        c = mix(c, mix(mix(vec3(.8, .82, .86), vec3(.24, .24, .27), rock) * (day * .8 + sunColor * lit * (.36 + .4 * dusk)), air, .45 - .1 * dusk + .5 * smoothstep(.15, .06, y)), smoothstep(soft, -soft, y - snow) * (1. - veil));
        lit = slopes(d, turn, back - y, 17., .11); c = mix(c, mix(vec3(.05, .07, .035) * (day + sunColor * lit * .75), air, .62 + .25 * smoothstep(.07, .02, y)), smoothstep(soft, -soft, y - back));
        if (y < front + soft) {
          lit = slopes(d, turn, front - y, 29., .77); float wood = grain(vec2(turn * 110., y * 30.), 110.), farm = smoothstep(.5, .62, grain(vec2(turn * 19., y * 9.), 19.) + (front - y) * 2. - .1);
          c = mix(c, mix(mix(vec3(.045, .065, .028), vec3(.095, .1, .05), farm) * (.5 + wood) * (day + sunColor * lit * .75), air, .36 + .4 * smoothstep(.045, 0., y)), smoothstep(soft, -soft, y - front));
        }
      }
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
    const W = info.stride, buffer = data.court, many = info.points, g = new THREE.BufferGeometry(), [corners, order] = info.blockers, start = many * W, floats = new Float32Array(buffer, 0, start / 4), bytes = new Uint8Array(buffer, 0, start);
    for (const t of Object.values(maps)) t.anisotropy = quality.sharp;
    // Each part goes to the graphics chip once, in a list of its own. The file as it is would be sent whole for every kind of number in it.
    const part = (name, Kind, from, n, scaled) => { const all = new Kind(buffer, 0, start / Kind.BYTES_PER_ELEMENT), step = W / Kind.BYTES_PER_ELEMENT, out = new Kind(many * n); for (let i = 0; i < many; i++) for (let k = 0; k < n; k++) out[i * n + k] = all[i * step + from + k]; g.setAttribute(name, new THREE.BufferAttribute(out, n, scaled)); };
    markHoops(floats, bytes, W, info); part('position', Float32Array, 0, 3); part('uv', Float32Array, 3, 2); part('normal', Int8Array, 20, 3, true); part('hoop', Uint8Array, 23, 1, true); part('paint', Uint8Array, 24, 4, true); glaze(floats, W / 4, new Uint32Array(buffer, start, info.indices), info.parts, g.attributes.paint.array); part('room', Uint16Array, 14, 2, true); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, start, info.indices), 1));
    U.cloud.value = maps.cloud; U.heaven.value = maps.heaven; U.floorSky.value = maps.floorSky; U.courtAt.value.set(info.near[0], info.near[2], 1 / (info.near[1] - info.near[0]), 1 / (info.near[3] - info.near[2])); this.back = []; this.glass = []; ruffle(g, info.parts);
    const materials = info.parts.map((p, i) => { if (p.kind === 'leaf') p = {...p, count: Math.floor(p.count / 6 * quality.leaves) * 6}; g.addGroup(p.start, p.count, i); const m = campus(p.kind, maps, quality); if (p.kind === 'glass') this.glass.push(m); if (p.back) this.back.push(m); return m; });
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
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2 * COURT.rope, 8), lit(new THREE.MeshLambertMaterial({color: '#fffdf4'}))); rope.rotation.z = Math.PI / 2; rope.position.set(0, .06, -COURT.front); scene.add(still(rope));
    // Foam wedges behind the rope, in the campus's white and green. Red ones close the corners.
    const wedge = new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [.34, 0], [.19, PADS.high], [.13, PADS.high]].map(p => new THREE.Vector2(...p))), {depth: 1, bevelEnabled: false}).rotateY(Math.PI / 2), spots = []; for (const [x0, x1, red] of [[-COURT.net, -COURT.rope, true], [-COURT.rope, PADS.gate[0]], [PADS.gate[1], COURT.rope], [COURT.rope, COURT.net, true]]) { const n = Math.round(x1 - x0), w = (x1 - x0) / n; for (let i = 0; i < n; i++) spots.push([x0 + i * w, w - .03, red ? '#a3362b' : i % 2 ? '#1d7446' : '#f4f1e6']); }
    const foam = new THREE.InstancedMesh(wedge, lit(new THREE.MeshLambertMaterial()), spots.length), m4 = new THREE.Matrix4(); for (const [i, [x, w, c]] of spots.entries()) { foam.setMatrixAt(i, m4.makeScale(w, 1, 1).setPosition(x, 0, -PADS.z)); foam.setColorAt(i, new THREE.Color(c)); } foam.frustumCulled = false; scene.add(live(still(foam)));
    const sun = this.sun = new THREE.DirectionalLight(); sun.castShadow = true; sun.shadow.mapSize.setScalar(quality.shade); sun.shadow.normalBias = .02; sun.shadow.bias = -.0006; sun.shadow.camera.up.set(0, 0, -1); sun.target.position.set((this.near[0] + this.near[1]) / 2, 0, (this.near[2] + this.near[3]) / 2);
    this.open = new THREE.HemisphereLight(); scene.add(sun, sun.target, this.open); this.at(15);
  }
  // Moves to an hour. The first call sets it at once; after that the sun travels there, quicker the further it has to go.
  at(hour) { this.goal = hour; if (this.hour === undefined) this.set(hour); }
  set(hour) {
    this.hour = hour; const l = this.now = lightAt(hour), [sx, sy, sz] = l.shadow, [x0, x1, z0, z1] = this.near; U.sun.value.set(...l.sun); for (const k of ['sunColor', 'zenith', 'horizon', 'bounce']) U[k].value.copy(color(l[k])); U.skyColor.value.copy(color(l.sky)); U.glow.value = l.glow; U.soften.value = 1.1 + 1.7 * l.glow;
    this.sun.position.set(sx, sy, sz).multiplyScalar(40).add(this.sun.target.position); this.dome.background.copy(color(l.bounce)); this.sun.color.copy(color(l.sunColor)); this.sun.intensity = Math.PI; this.open.color.copy(color(l.sky)); this.open.groundColor.copy(color(l.bounce)); this.open.intensity = Math.PI; for (const m of this.tinted) { m.color.copy(color(l.sky.map((v, i) => v * .8 + l.sunColor[i] * .25))); if (m.userData.dye) m.color.multiply(m.userData.dye); }
    // The sun's shadow map is wrapped tightly round the court floor and the bodies standing on it.
    const c = this.sun.shadow.camera, box = new THREE.Box3(), p = new THREE.Vector3(); c.position.copy(this.sun.position); c.lookAt(this.sun.target.position); c.updateMatrixWorld(); for (const x of [x0, x1]) for (const y of [0, 2]) for (const z of [z0, z1]) box.expandByPoint(p.set(x, y, z).applyMatrix4(c.matrixWorldInverse));
    c.left = box.min.x; c.right = box.max.x; c.bottom = box.min.y; c.top = box.max.y; c.near = 1; c.far = 1 - box.min.z; c.updateProjectionMatrix();
    const e = this.eye; e.position.set(2 + sx * 65, 2 + sy * 65, -13 + sz * 65); e.up.set(0, 0, -1); e.lookAt(2, 2, -13); e.updateMatrixWorld(); U.sunMatrix.value.multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse); this.stale = true;
  }
  // What has to be redrawn before the picture itself: nothing, unless the sun has moved.
  prepare(renderer, time) {
    const step = Math.min(.05, Math.max(0, time - (this.clock ?? time))), left = this.goal - this.hour; this.clock = time;
    if (left) { const go = Math.max(Math.abs(left) * 2.2, .12) * step; this.set(Math.abs(left) < .004 || go >= Math.abs(left) ? this.goal : this.hour + Math.sign(left) * go); }
    U.time.value = time % 3600; renderer.toneMappingExposure = this.now.exposure; if (!this.stale) return; this.stale = false;
    const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(this.depth); renderer.setClearColor('#ffffff', 1); renderer.clear(); renderer.render(this.casters, this.eye); renderer.setRenderTarget(null); renderer.toneMapping = tone;
    if (this.goal !== this.hour && this.env) return;       // reflections wait until the sun has arrived
    if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return;       // an old phone goes without reflections
    const old = this.env; this.env = (this.baker ??= new THREE.PMREMGenerator(renderer)).fromScene(this.dome, 0, .1, 200); if (this.reflect) this.scene.environment = this.env.texture; for (const m of this.glass) m.envMap = this.env.texture; old?.dispose();
  }
  dispose() { this.depth.dispose(); this.env?.dispose(); this.baker?.dispose(); }
}
// The crowns in the model are smooth lumps. This pushes the twigs on them in and out in clumps and makes each one larger, so a crown gets a ragged edge with gaps in it.
function ruffle(g, parts) {
  const P = g.attributes.position.array, I = g.index.array, lump = (x, y, z) => Math.sin(x * 2.3 + 1.7 * Math.sin(y * 1.9)) * Math.sin(y * 2.7 + 1.3 * Math.sin(z * 2.1)) * Math.sin(z * 2.5 + 1.1 * Math.sin(x * 1.7)), N = g.attributes.normal.array;
  for (const {kind, start, count} of parts) if (kind === 'leaf') for (let t = start; t < start + count; t += 6) {
    const four = [I[t], I[t + 1], I[t + 2], I[t + 5]], mid = [0, 1, 2].map(k => four.reduce((s, v) => s + P[v * 3 + k], 0) / 4), wide = Math.hypot(...[0, 1, 2].map(k => P[four[0] * 3 + k] - mid[k])), push = Math.min(1, wide * 2.4) * (.5 * lump(...mid) + .22 * lump(...mid.map(v => v * 2.7)) - .04);
    for (const v of four) for (let k = 0; k < 3; k++) P[v * 3 + k] = mid[k] + N[four[0] * 3 + k] / 127 * push + (P[v * 3 + k] - mid[k]) * (wide > .3 ? 1.45 : 1.1);
  }
}
// Gives every window pane three random numbers in place of its paint. Corners in the same place belong to the same pane.
function glaze(P, F, index, parts, paint) {
  for (const {kind, start, count} of parts) {
    if (kind !== 'glass') continue; const up = new Map(), key = i => `${Math.round(P[i * F] * 50)},${Math.round(P[i * F + 1] * 50)},${Math.round(P[i * F + 2] * 50)}`, top = k => { while (up.get(k) !== k) k = up.get(k); return k; };
    for (let t = start; t < start + count; t += 3) { const [a, b, c] = [0, 1, 2].map(k => { const at = key(index[t + k]); if (!up.has(at)) up.set(at, at); return top(at); }); up.set(b, a); up.set(top(c), a); }
    for (let t = start; t < start + count; t++) { let n = 7; for (const c of top(key(index[t]))) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0; for (let k = 0; k < 3; k++) paint[index[t] * 4 + k] = (n = Math.imul(n ^ n >>> 13, 1274126177) >>> 0) >>> 11 & 255; }
  }
}
// Writes into a spare byte of each corner whether it belongs to a backboard (.5) or to a post or rim (1).
function markHoops(P, bytes, B, {walls, rims}) {
  const boards = walls.filter(w => w.kind === 'board'), posts = walls.filter(w => w.kind === 'post'), F = B / 4;
  for (let i = 0; i < bytes.length / B; i++) {
    const x = P[i * F], y = P[i * F + 1], z = P[i * F + 2]; if (Math.abs(x) > 1.1 || y < .1 || y > 4.1) continue;
    const post = posts.find(w => Math.hypot(x - (w.a[0] + w.b[0]) / 2, z - w.a[1]) < .2); if (post && Math.abs(bytes[i * B + 21] << 24 >> 24) < 60) { const nx = x - (post.a[0] + post.b[0]) / 2, nz = z - post.a[1], l = Math.hypot(nx, nz) || 1; bytes[i * B + 20] = nx / l * 127; bytes[i * B + 22] = nz / l * 127; }       // the pole is a pipe, not eight flat sides
    const flat = boards.some(b => Math.abs(z - b.a[1]) < .12 && y > b.bottom - .1), k = boards.findIndex((b, n) => z > Math.min(b.a[1], posts[n].a[1], rims[n].at[2]) - .35 && z < Math.max(b.a[1], posts[n].a[1], rims[n].at[2]) + .35);
    if (k < 0) continue; const net = y < rims[k].at[1] - .05 && Math.hypot(x - rims[k].at[0], z - rims[k].at[2]) < rims[k].r + .04; bytes[i * B + 23] = net ? 0 : flat ? 128 : 255;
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

const UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, 1);
// Both sets of stumps and bails, in two draws. wicket.js moves them.
export class Wickets {
  constructor(scene) {
    const wood = lit(new THREE.MeshStandardMaterial({color: '#dcb67e', roughness: .5, map: GRAIN.map, normalMap: GRAIN.normalMap})), turned = (points, n) => new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), n), h = STUMPS.height / 2;       // varnished ash, turned on a lathe
    this.stumps = new THREE.InstancedMesh(turned([[0, -h], [.012, -h], [.0172, -h + .03], [.0178, -.1], [.0178, h - .115], [.0162, h - .11], [.0162, h - .104], [.0178, h - .099], [.0178, h - .085], [.0162, h - .08], [.0162, h - .074], [.0178, h - .069], [.0176, h - .016], [.0155, h - .005], [.011, h - .001], [.0065, h - .004], [0, h - .005]], 18), wood, 6); this.bails = new THREE.InstancedMesh(turned([[0, -.055], [.0036, -.054], [.0042, -.036], [.0068, -.034], [.0076, -.024], [.0058, -.013], [.0082, 0], [.0058, .013], [.0076, .024], [.0068, .034], [.0042, .036], [.0036, .054], [0, .055]], 10), wood, 4); 
    this.timber = new Timber(); this.m = new THREE.Matrix4(); this.at = new THREE.Vector3(); this.way = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.one = new THREE.Vector3(1, 1, 1); for (const m of [this.stumps, this.bails]) { m.frustumCulled = false; scene.add(live(m)); } this.put();
  }
  put() {
    for (const o of this.timber.parts) { const stump = o.lie[1] === 1; (stump ? this.stumps : this.bails).setMatrixAt(o.end * (stump ? 3 : 2) + o.i, this.m.compose(this.at.fromArray(o.p), this.q.setFromUnitVectors(UP, this.way.fromArray(o.u)), this.one)); }
    this.stumps.instanceMatrix.needsUpdate = this.bails.instanceMatrix.needsUpdate = true;
  }
  reset() { this.timber.reset(); this.put(); }
  strike(end, hits) { this.timber.strike(end, hits); }
  update(dt) { if (this.timber.update(dt)) this.put(); }
}

const DUST = 24, MARKS = 64, SHUTTER = .6, LAST = .75;       // LAST: how long dust hangs, in seconds. SHUTTER: the share of a frame the camera's shutter is open
// A leather ball with a raised seam round its middle. The threads and creases are in the picture (tools/make_gear.py).
function ballShape() {
  const g = sheet(44, 28, (u, v) => { const t = (v - .5) * 2, tilt = -(t * .55 + t * t * t * .45) * Math.PI / 2, up = Math.abs(tilt) * BALL.radius * 1000, r = BALL.radius + (up < 9 ? .0007 * (1 - up / 9) ** .5 - .0004 * Math.exp(-up * up) : 0), a = u * Math.PI * 2; return [Math.sin(a) * Math.cos(tilt) * r, Math.sin(tilt) * r, Math.cos(a) * Math.cos(tilt) * r]; }, (u, v) => { const t = (v - .5) * 2; return [u, .5 + (t * .55 + t * t * t * .45) / 2]; });
  const n = g.attributes.normal, p = g.attributes.position; for (let i = 0; i < p.count; i++) { const l = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)); n.setXYZ(i, p.getX(i) / l, p.getY(i) / l, p.getZ(i) / l); } return g;
}
export class Ball {
  constructor(scene, maps) {
    this.mesh = new THREE.Mesh(ballShape(), lit(new THREE.MeshStandardMaterial({map: maps.ball, normalMap: maps.ballRelief, normalScale: new THREE.Vector2(1, -1)}), {packed: true})); scene.add(live(this.mesh));
    // What a shutter does to something this quick: a smear as long as the way it goes while the shutter is open, thinning towards its tail.
    const tail = new THREE.CylinderGeometry(.96, .7, 1, 12, 1, true).translate(0, -.5, 0).rotateX(Math.PI / 2), tone = new Float32Array(tail.attributes.position.count * 4).fill(1); for (let i = 0; i < tone.length / 4; i++) tone[i * 4 + 3] = tail.attributes.position.getZ(i) < -.5 ? 0 : 1; tail.setAttribute('color', new THREE.BufferAttribute(tone, 4));
    this.smear = new THREE.Mesh(tail, new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, opacity: .55, depthWrite: false})); this.smear.material.userData.dye = new THREE.Color('#8c2a20'); this.smear.frustumCulled = false; scene.add(this.smear); this.ahead = new THREE.Vector3(); this.turn = new THREE.Quaternion(); this.axis = new THREE.Vector3();
    const g = new THREE.BufferGeometry(); this.dust = new Float32Array(DUST * 3); this.fly = new Float32Array(DUST * 3); g.setAttribute('position', new THREE.BufferAttribute(this.dust, 3)); this.puffs = new THREE.Points(g, new THREE.PointsMaterial({map: softSpot(), size: .07, transparent: true, opacity: 0, depthWrite: false})); this.puffs.frustumCulled = false; this.puffs.visible = false; this.puffs.material.userData.dye = new THREE.Color('#d9c3a0'); scene.add(this.puffs);
    // The red the leather leaves where it lands. It stays for the innings.
    this.marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({map: this.puffs.material.map, transparent: true, opacity: .42, depthWrite: false}), MARKS); this.marks.material.userData.dye = new THREE.Color('#5e2018'); this.marks.frustumCulled = false; this.marks.renderOrder = 1; this.m = new THREE.Matrix4(); scene.add(this.marks); this.wipe();
  }
  wipe() { this.marks.count = this.made = 0; }
  // v: how it leaves the ground. It skids a little, so the mark is longer than it is wide.
  mark(at, v, force) {
    const fast = Math.hypot(v[0], v[2]), long = .045 + Math.min(.11, fast * .004), wide = .035 + Math.min(.015, force * .002), i = this.made++ % MARKS; if (at[1] > BALL.radius + .1) return;
    this.m.makeRotationY(Math.atan2(v[0], v[2])).scale(this.ahead.set(wide * 1.6, 1, long * 1.6)).setPosition(at[0], .006, at[2]); this.marks.setMatrixAt(i, this.m); this.marks.count = Math.min(MARKS, this.made); this.marks.instanceMatrix.needsUpdate = true;
  }
  clear() { this.smear.visible = false; this.mesh.rotation.set(0, .5, Math.PI / 2 - .2); }       // held with the seam upright
  // Dust off the ground: low and wide, more of it when the ball lands harder.
  puff(at, force) {
    const hard = Math.min(1, force / 7); for (let i = 0; i < DUST; i++) { const a = i * 2.4, s = (.35 + i % 5 * .2) * hard; this.dust.set([at[0], at[1] - BALL.radius + .03, at[2]], i * 3); this.fly.set([Math.cos(a) * s, (.25 + i % 4 * .22) * hard, Math.sin(a) * s], i * 3); }
    this.age = 0; this.thick = .2 + .3 * hard; this.puffs.visible = true;
  }
  // v: its speed, if it is free.
  place(p, spin, dt, eye, moving, v) {
    const m = this.mesh; m.position.set(p[0], p[1], p[2]); m.scale.setScalar(moving ? 1 + Math.max(0, m.position.distanceTo(eye) - 8) * .05 : 1);       // a little bigger far away, or a phone shows two pixels
    if (spin) { const s = Math.hypot(spin[0], spin[1], spin[2]); if (s > .1) m.quaternion.premultiply(this.turn.setFromAxisAngle(this.axis.set(spin[0] / s, spin[1] / s, spin[2] / s), s * dt)); }
    const fast = v ? Math.hypot(v[0], v[1], v[2]) : 0, long = fast * Math.min(dt, 1 / 30) * SHUTTER, o = this.smear; if (o.visible = moving && long > BALL.radius) { const r = BALL.radius * m.scale.x; o.position.copy(m.position); o.quaternion.setFromUnitVectors(AHEAD, this.ahead.set(v[0] / fast, v[1] / fast, v[2] / fast)); o.scale.set(r, r, long + r); }
    if (this.puffs.visible) {
      this.age += dt; const o = this.puffs.material, k = this.age / LAST, slow = Math.exp(-dt * 2.5); if (k >= 1) this.puffs.visible = false; o.opacity = this.thick * Math.max(0, 1 - k) ** 1.5; o.size = .05 + .2 * Math.sqrt(k);
      for (let i = 0; i < DUST * 3; i++) { this.fly[i] *= slow; this.dust[i] += this.fly[i] * dt; } this.puffs.geometry.attributes.position.needsUpdate = true;
    }
  }
}
