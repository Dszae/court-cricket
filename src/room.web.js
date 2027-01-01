// How the court sounds in a browser. Every effect comes from its own place, later and duller the further off it is, and the real buildings answer it.
import {Asset} from 'expo-asset';
import {info} from './files';

const SPEED = 343, MIDDLE = [0, -10], LOUD = .5;       // of sound, in m/s. MIDDLE: the middle of the pitch. LOUD: all the echoes together, against the sound itself

// What comes back from one clap in the middle of the pitch: an echo from the nearest point of each wall, then the last scatter between the buildings.
function answer(ctx) {
  const rate = ctx.sampleRate, out = ctx.createBuffer(2, rate * .9, rate), [left, right] = [0, 1].map(i => out.getChannelData(i));
  for (const {a, b, kind, top} of info.court.walls) {
    if (kind === 'fence' || kind === 'post' || top < 2) continue; const d = [b[0] - a[0], b[1] - a[1]], k = Math.min(1, Math.max(0, ((MIDDLE[0] - a[0]) * d[0] + (MIDDLE[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2))), x = a[0] + d[0] * k - MIDDLE[0], far = Math.hypot(x, a[1] + d[1] * k - MIDDLE[1]); if (far > 45) continue;
    const at = Math.round(2 * far / SPEED * rate), loud = 2.2 / far, side = x / far; for (let i = 0; i < rate * .006 && at + i < left.length; i++) { const v = (Math.random() * 2 - 1) * loud * Math.exp(-i / rate * 700); left[at + i] += v * (1 - side * .6); right[at + i] += v * (1 + side * .6); }       // brick and windows blur an echo a little
  }
  for (let i = Math.round(rate * .05); i < left.length; i++) { const v = .018 * Math.exp(-i / rate * 7); left[i] += (Math.random() * 2 - 1) * v; right[i] += (Math.random() * 2 - 1) * v; }
  let sum = 0; for (const c of [left, right]) for (const v of c) sum += v * v; const k = LOUD / Math.sqrt(sum / 2); for (const c of [left, right]) for (let i = 0; i < c.length; i++) c[i] *= k; return out;
}

export function openRoom(files) {
  const Kind = globalThis.AudioContext || globalThis.webkitAudioContext; if (!Kind) return null;
  const ctx = new Kind(), sounds = {}, out = ctx.createDynamicsCompressor(), walls = ctx.createConvolver(); out.threshold.value = -8; out.ratio.value = 6; out.connect(ctx.destination); walls.normalize = false; walls.buffer = answer(ctx); walls.connect(out);
  ctx.createPanner().panningModel = 'HRTF';       // has the browser load its ears now and not at the first hit
  for (const [k, file] of Object.entries(files)) fetch(Asset.fromModule(file).uri).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(b => { sounds[k] = b; }, () => {});
  // x: metres to the right, away: metres off. Nothing away is a sound of the game's own, such as a button: it has no place and no echo.
  function play(name, volume, rate, away = 0, x = 0) {
    const buffer = sounds[name]; if (!buffer) return; if (ctx.state !== 'running') { ctx.resume().then(() => play(name, volume, rate, away, x), () => {}); return; }       // browsers keep it shut until the first touch
    const source = ctx.createBufferSource(), level = ctx.createGain(); source.buffer = buffer; source.playbackRate.value = rate; level.gain.value = volume / (1 + away / 14);
    if (away < .5) { source.connect(level).connect(out); source.start(); return; }
    const dull = ctx.createBiquadFilter(), place = ctx.createPanner(), echo = ctx.createGain(), side = Math.max(-away, Math.min(away, x)); dull.type = 'lowpass'; dull.frequency.value = (2500 + 15000 * Math.min(1, volume)) * Math.exp(-away / 70);       // a soft touch has less edge to it, and air takes the highs first
    place.panningModel = 'HRTF'; place.rolloffFactor = 0; place.positionX.value = side; place.positionZ.value = -Math.sqrt(away * away - side * side); echo.gain.value = volume * .5;
    source.connect(dull); dull.connect(level).connect(place).connect(out); dull.connect(echo).connect(walls); source.start(ctx.currentTime + away / SPEED);
  }
  return {play, wake: on => { (on ? ctx.resume() : ctx.suspend()).catch(() => {}); }, close: () => { ctx.close().catch(() => {}); }};
}
