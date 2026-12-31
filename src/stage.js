// The 3D view: opens the graphics context, runs the frame loop and watches how fast it goes.
import {useCallback, useEffect, useRef} from 'react';
import {PixelRatio, Platform, View, useWindowDimensions} from 'react-native';
import {GLView} from 'expo-gl';
import * as THREE from 'three';
import {info, loadAll} from './files';
import {Match} from './match';
import {QUALITY} from './config';

function makeRenderer(gl) {
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  // three expects a page canvas. This is the part of one it touches.
  const canvas = Platform.OS === 'web' ? gl.canvas : {width: w, height: h, style: {}, addEventListener() {}, removeEventListener() {}, clientWidth: w, clientHeight: h, getContext: () => gl};
  const renderer = new THREE.WebGLRenderer({canvas, context: gl, antialias: true, powerPreference: 'high-performance'}); renderer.debug.checkShaderErrors = Platform.OS === 'web';      // expo-gl prints empty warnings otherwise
  renderer.setPixelRatio(1); renderer.setSize(w, h, false); return renderer;
}

// The match's msaa is for the glow's own picture, which expo-gl can't smooth on phones; glow.js does it another way there.
// Give it a new key to change quality. The picture is drawn small and stretched to the screen, which is where most of the speed comes from.
export function Stage({quality, onReady, onPart, onError, onTell, onSpeed}) {
  const {width, height} = useWindowDimensions(), alive = useRef(true), calls = useRef({}); useEffect(() => { calls.current = {onReady, onPart, onError, onTell, onSpeed}; });
  const k = Math.min(1, QUALITY[quality].pixels / (Math.min(width, height) * PixelRatio.get()));
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const open = useCallback(async gl => {
    try {
      const assets = await loadAll(p => calls.current.onPart?.(p)); if (!alive.current) return;
      const renderer = makeRenderer(gl), m = new Match(renderer, assets, info, (kind, d) => calls.current.onTell(kind, d), {...QUALITY[quality], ...(Platform.OS !== 'web' && {msaa: 0, lens: false})}); m.gl = gl; if (Platform.OS === 'web') globalThis.match = m;
      let w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, last = 0, frames = 0, time = 0, work = 0; m.size(w, h);
      const frame = now => {
        if (!alive.current) { m.dispose(); renderer.dispose(); return; }
        requestAnimationFrame(frame); const dt = last ? (now - last) / 1000 : 1 / 60; last = now; if (m.hold || m.idle) return;
        if (Platform.OS !== 'web') gl.getError();       // waits for the last picture. expo-gl queues without limit, so a slow phone would fall seconds behind the finger
        if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) { w = gl.drawingBufferWidth; h = gl.drawingBufferHeight; renderer.setSize(w, h, false); m.size(w, h); }
        const from = performance.now(); m.update(dt); gl.endFrameEXP(); work += performance.now() - from;
        if (dt < .5) { frames++; time += dt; } if (time > 1.5) { calls.current.onSpeed?.({fps: frames / time, work: work / frames, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles}); frames = time = work = 0; }
      };
      m.update(1 / 60); gl.endFrameEXP(); calls.current.onReady(m); requestAnimationFrame(frame);
    } catch (e) { console.error(e); calls.current.onError(String(e?.message || e)); }
  }, [quality]);
  return <View style={{flex: 1, overflow: 'hidden'}} pointerEvents="none"><GLView style={{width: Math.round(width * k), height: Math.round(height * k), transformOrigin: 'top left', transform: [{scale: 1 / k}]}} msaaSamples={QUALITY[quality].msaa} onContextCreate={open} /></View>;
}
