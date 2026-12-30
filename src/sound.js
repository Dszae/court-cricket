// All sound in one place. Effects get quieter with distance. expo-audio has no left and right, so that is as far as position goes.
import {createAudioPlayer, setAudioModeAsync} from 'expo-audio';

const FILES = {
  bat: require('../assets/sound/bat.wav'), edge: require('../assets/sound/edge.wav'), bounce: require('../assets/sound/bounce.wav'), wall: require('../assets/sound/wall.wav'), roll: require('../assets/sound/roll.wav'), catch: require('../assets/sound/catch.wav'), stumps: require('../assets/sound/stumps.wav'), whoosh: require('../assets/sound/whoosh.wav'),
  cheer: require('../assets/sound/cheer.wav'), groan: require('../assets/sound/groan.wav'), four: require('../assets/sound/four.wav'), six: require('../assets/sound/six.wav'), tap: require('../assets/sound/tap.wav'), campus: require('../assets/sound/campus.wav'), music: require('../assets/sound/music.wav'),
};
const GAP = {roll: 850, bounce: 60, wall: 90, cheer: 800}, players = {}, last = {}, loops = {music: 0, campus: 0}; let sfx = .9, ready = false, awake = true;
const safe = f => { try { return f(); } catch { return null; } };       // sound must never stop the game
export function openSound() { if (ready) return; ready = true; setAudioModeAsync({playsInSilentMode: false}).catch(() => {}); for (const [k, file] of Object.entries(FILES)) players[k] = safe(() => createAudioPlayer(file, {updateInterval: 60000})); }
export function closeSound() { for (const k of Object.keys(players)) { safe(() => players[k].remove()); delete players[k]; } ready = false; }
export function play(name, volume = 1, distance = 0) {
  const p = players[name], now = Date.now(), v = Math.min(1, volume) * sfx / (1 + distance / 14); if (!p || v < .02 || !awake || now - (last[name] || 0) < (GAP[name] || 40)) return; last[name] = now;
  safe(() => { p.volume = v; p.seekTo(0); p.play(); });
}
function loop(name, volume) { const p = players[name], v = awake ? volume : 0; if (!p || v === loops[name]) return; const was = loops[name]; loops[name] = v; safe(() => { p.loop = true; p.volume = v; if (v && !was) p.play(); else if (!v) p.pause(); }); }
let mood = {menu: true, music: .4};
function refresh() { loop('music', mood.menu ? mood.music * .7 : 0); loop('campus', mood.menu ? 0 : sfx * .5); }
export function levels(settings, menu) { sfx = settings.sound; mood = {menu, music: settings.music}; refresh(); }
export function wake(on) { awake = on; refresh(); }
