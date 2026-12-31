// A faint glow round the sun, glints and bright paint, and a soft background in close-ups and replays. On High and Ultra only. The scene is drawn into a picture with more range than the screen has.
import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';
import {Pass, FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js';
import {FXAAPass} from 'three/examples/jsm/postprocessing/FXAAPass.js';

const STRENGTH = .14, SPREAD = .5, BRIGHT = 3.2;       // BRIGHT is above sunlit white, so only highlights glow

// Blurs what is far in front of or behind the point in focus, the way a long lens does.
class LensPass extends Pass {
  constructor(camera) {
    super(); this.camera = camera; this.material = new THREE.ShaderMaterial({depthTest: false, depthWrite: false, uniforms: {tDiffuse: {value: null}, tDepth: {value: null}, near: {value: camera.near}, far: {value: camera.far}, focal: {value: 5}, size: {value: 0}, aspect: {value: 1}},
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `
      uniform sampler2D tDiffuse, tDepth; uniform float near, far, focal, size, aspect; varying vec2 at;
      float blur(vec2 p) { float z = near * far / (far - texture2D(tDepth, p).r * (far - near)); return clamp((abs(1. - focal / z) - .12) * 1.25, 0., 1.); }
      void main() {
        float own = blur(at); vec3 sum = texture2D(tDiffuse, at).rgb; float all = 1.;
        for (int i = 1; i < 22; i++) { float r = sqrt(float(i) / 22.), a = float(i) * 2.39996; vec2 p = at + vec2(cos(a), sin(a) * aspect) * r * size * own; float w = blur(p) >= own * .5 ? 1. : .08; sum += min(texture2D(tDiffuse, p).rgb, vec3(12.)) * w; all += w; }       // sharp things don't smear over the soft background
        gl_FragColor = vec4(sum / all, 1.);
      }`}); this.quad = new FullScreenQuad(this.material);
  }
  render(renderer, write, read) { const u = this.material.uniforms; u.tDiffuse.value = read.texture; u.tDepth.value = read.depthTexture; u.near.value = this.camera.near; u.far.value = this.camera.far; u.aspect.value = read.width / read.height; renderer.setRenderTarget(this.renderToScreen ? null : write); this.quad.render(renderer); }
  dispose() { this.material.dispose(); this.quad.dispose(); }
}

// Returns null where it can't run, and the match draws straight to the screen.
export function openGlow(renderer, scene, camera, {glow, msaa, lens: soft = true}) {
  if (!glow || !renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return null;
  const {x: w, y: h} = renderer.getSize(new THREE.Vector2()), composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, {type: THREE.HalfFloatType, samples: msaa, ...(soft && {depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType)})})), lens = new LensPass(camera); lens.enabled = false;
  // shortcut: phones go without the soft background, because reading depth through expo-gl hasn't been tried on one
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(lens); composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), STRENGTH, SPREAD, BRIGHT)); composer.addPass(new OutputPass()); if (!msaa) composer.addPass(new FXAAPass());
  return {render(dt, focus = 0, focal = 5) { const u = lens.material.uniforms; lens.enabled = soft && focus > 0; u.size.value = focus * .0085; u.focal.value = focal; composer.render(dt); }, setSize: (a, b) => composer.setSize(a, b), dispose() { for (const p of composer.passes) p.dispose(); composer.dispose(); }};
}
