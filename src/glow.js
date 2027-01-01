// Shade where surfaces meet, a faint glow round the sun, glints and bright paint, and a soft background in close-ups and replays. On High and Ultra only. The scene is drawn into a picture with more range than the screen has.
import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';
import {Pass, FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js';
import {FXAAPass} from 'three/examples/jsm/postprocessing/FXAAPass.js';

// Ambient occlusion. Skylight hardly gets in where things meet: under an arm, behind a pad, round the foot of a stump. It is worked out from the depth picture at half size, then smoothed along surfaces.
// It multiplies the finished picture, so places in full sun get less of it: the sun isn't what corners keep out.
const VERTEX = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }', DEPTH = 'uniform sampler2D tDepth; uniform float near, far; uniform vec2 lens, texel; varying vec2 at; float away(vec2 p) { return near * far / (far - texture2D(tDepth, p).r * (far - near)); }';
class ShadePass extends Pass {
  constructor(camera, w, h) {
    super(); this.camera = camera; this.small = new THREE.WebGLRenderTarget(1, 1, {depthBuffer: false}); const own = {depthTest: false, depthWrite: false, vertexShader: VERTEX}, same = {tDepth: {value: null}, near: {value: 0}, far: {value: 0}, lens: {value: new THREE.Vector2()}, texel: {value: new THREE.Vector2()}};
    this.find = new FullScreenQuad(new THREE.ShaderMaterial({...own, uniforms: same, fragmentShader: `${DEPTH}
      vec3 spot(vec2 p) { float z = away(p); return vec3((p * 2. - 1.) * lens * z, -z); }
      void main() {
        vec3 p = spot(at); if (-p.z > 60.) { gl_FragColor = vec4(1.); return; }
        vec3 l = p - spot(at - vec2(texel.x, 0.)), r = spot(at + vec2(texel.x, 0.)) - p, d = p - spot(at - vec2(0., texel.y)), u = spot(at + vec2(0., texel.y)) - p, n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
        float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), reach = .42, sum = 0.; vec2 wide = min(vec2(reach / -p.z) / lens * .5, vec2(.12));
        for (int i = 0; i < 12; i++) { float k = (float(i) + .5) / 12., a = turn + float(i) * 2.39996; vec3 v = spot(at + vec2(cos(a), sin(a)) * k * wide) - p; float q = dot(v, v); sum += max(dot(v, n) + p.z * .0025, 0.) / (q + .0008) * pow(max(1. - q / (reach * reach), 0.), 2.) * sqrt(q + .0001) * k; }
        gl_FragColor = vec4(vec3(clamp(1. - sum * .42, 0., 1.)), 1.);
      }`}));
    this.lay = new FullScreenQuad(new THREE.ShaderMaterial({...own, uniforms: {...same, tDiffuse: {value: null}, tShade: {value: null}}, fragmentShader: `${DEPTH}
      uniform sampler2D tDiffuse, tShade;
      void main() {
        vec4 c = texture2D(tDiffuse, at); float z = away(at), sum = 0., all = 0.;
        if (z < 60.) { for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec2 p = at + (vec2(x, y) + .5) * texel * 2.; float w = 1. / (.02 + abs(away(p) - z) / z * 12.); sum += texture2D(tShade, p).r * w; all += w; }
          c.rgb *= mix(1., sum / all, mix(.95, .5, smoothstep(.25, 1.3, dot(c.rgb, vec3(.2126, .7152, .0722))))); }
        gl_FragColor = c;
      }`})); this.setSize(w, h);
  }
  setSize(w, h) { this.small.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.find.material.uniforms.texel.value.set(1 / w, 1 / h); }
  render(renderer, write, read) {
    const u = this.find.material.uniforms, v = this.lay.material.uniforms, c = this.camera, half = Math.tan(c.fov * Math.PI / 360); this.depth = u.tDepth.value = read.depthTexture; u.near.value = c.near; u.far.value = c.far; u.lens.value.set(half * c.aspect, half);
    renderer.setRenderTarget(this.small); this.find.render(renderer); v.tDiffuse.value = read.texture; v.tShade.value = this.small.texture; renderer.setRenderTarget(write); this.lay.render(renderer);
  }
  dispose() { this.small.dispose(); for (const q of [this.find, this.lay]) { q.material.dispose(); q.dispose(); } }
}

const STRENGTH = .14, SPREAD = .5, BRIGHT = 3.2;       // BRIGHT is above sunlit white, so only highlights glow

// Blurs what is far in front of or behind the point in focus, the way a long lens does.
class LensPass extends Pass {
  constructor(camera, shade) {
    super(); this.camera = camera; this.shade = shade; this.material = new THREE.ShaderMaterial({depthTest: false, depthWrite: false, uniforms: {tDiffuse: {value: null}, tDepth: {value: null}, near: {value: camera.near}, far: {value: camera.far}, focal: {value: 5}, size: {value: 0}, aspect: {value: 1}},
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `
      uniform sampler2D tDiffuse, tDepth; uniform float near, far, focal, size, aspect; varying vec2 at;
      float blur(vec2 p) { float z = near * far / (far - texture2D(tDepth, p).r * (far - near)); return clamp((abs(1. - focal / z) - .12) * 1.25, 0., 1.); }
      void main() {
        float own = blur(at); vec3 sum = texture2D(tDiffuse, at).rgb; float all = 1.;
        for (int i = 1; i < 22; i++) { float r = sqrt(float(i) / 22.), a = float(i) * 2.39996; vec2 p = at + vec2(cos(a), sin(a) * aspect) * r * size * own; float w = blur(p) >= own * .5 ? 1. : .08; sum += min(texture2D(tDiffuse, p).rgb, vec3(12.)) * w; all += w; }       // sharp things don't smear over the soft background
        gl_FragColor = vec4(sum / all, 1.);
      }`}); this.quad = new FullScreenQuad(this.material);
  }
  render(renderer, write, read) { const u = this.material.uniforms; u.tDiffuse.value = read.texture; u.tDepth.value = this.shade.depth; u.near.value = this.camera.near; u.far.value = this.camera.far; u.aspect.value = read.width / read.height; renderer.setRenderTarget(this.renderToScreen ? null : write); this.quad.render(renderer); }
  dispose() { this.material.dispose(); this.quad.dispose(); }
}

// Returns null where it can't run, and the match draws straight to the screen.
export function openGlow(renderer, scene, camera, {glow, msaa, lens: soft = true}) {
  if (!glow || !renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return null;
  const {x: w, y: h} = renderer.getSize(new THREE.Vector2()), composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, {type: THREE.HalfFloatType, samples: msaa, ...(soft && {depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType)})})), shade = new ShadePass(camera, w, h), lens = new LensPass(camera, shade); lens.enabled = false; shade.enabled = soft;
  // shortcut: phones go without the shade and the soft background, because reading depth through expo-gl hasn't been tried on one
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(shade); composer.addPass(lens); composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), STRENGTH, SPREAD, BRIGHT)); composer.addPass(new OutputPass()); if (!msaa) composer.addPass(new FXAAPass());
  return {render(dt, focus = 0, focal = 5) { const u = lens.material.uniforms; lens.enabled = soft && focus > 0; u.size.value = focus * .0085; u.focal.value = focal; composer.render(dt); }, setSize: (a, b) => composer.setSize(a, b), dispose() { for (const p of composer.passes) p.dispose(); composer.dispose(); }};
}
