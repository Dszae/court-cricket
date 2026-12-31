// A faint glow round the sun, glints and bright paint, on High and Ultra only. The scene is drawn into a picture with more range than the screen has.
import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';
import {FXAAPass} from 'three/examples/jsm/postprocessing/FXAAPass.js';

const STRENGTH = .14, SPREAD = .5, BRIGHT = 3.2;       // BRIGHT is above sunlit white, so only highlights glow

// Returns null where it can't run, and the match draws straight to the screen.
export function openGlow(renderer, scene, camera, {glow, msaa}) {
  if (!glow || !renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return null;
  const {x: w, y: h} = renderer.getSize(new THREE.Vector2()), composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, {type: THREE.HalfFloatType, samples: msaa}));
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), STRENGTH, SPREAD, BRIGHT)); composer.addPass(new OutputPass()); if (!msaa) composer.addPass(new FXAAPass());
  return {render: dt => composer.render(dt), setSize: (a, b) => composer.setSize(a, b), dispose() { for (const p of composer.passes) p.dispose(); composer.dispose(); }};
}
