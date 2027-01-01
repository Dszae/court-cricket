// All sound in one place. Effects get quieter with distance. In a browser each has a place of its own (room.web.js). On phones expo-audio can't pan, so a few have a left and a right version.
import {createAudioPlayer, setAudioModeAsync} from 'expo-audio';
import * as Speech from 'expo-speech';
import {openRoom} from './room';

const FILES = {
  bat: require('../assets/sound/bat.wav'), edge: require('../assets/sound/edge.wav'), bounce: require('../assets/sound/bounce.wav'), wall: require('../assets/sound/wall.wav'), roll: require('../assets/sound/roll.wav'), catch: require('../assets/sound/catch.wav'), stumps: require('../assets/sound/stumps.wav'), whoosh: require('../assets/sound/whoosh.wav'),
  'wall-l': require('../assets/sound/wall-l.wav'), 'wall-r': require('../assets/sound/wall-r.wav'), 'catch-l': require('../assets/sound/catch-l.wav'), 'catch-r': require('../assets/sound/catch-r.wav'), rim: require('../assets/sound/rim.wav'), step: require('../assets/sound/step.wav'), 'step-l': require('../assets/sound/step-l.wav'), 'step-r': require('../assets/sound/step-r.wav'), fence: require('../assets/sound/fence.wav'), board: require('../assets/sound/board.wav'),
  cheer: require('../assets/sound/cheer.wav'), groan: require('../assets/sound/groan.wav'), four: require('../assets/sound/four.wav'), six: require('../assets/sound/six.wav'), tap: require('../assets/sound/tap.wav'), campus: require('../assets/sound/campus.wav'), music: require('../assets/sound/music.wav'),
};
const GAP = {roll: 850, bounce: 60, wall: 90, cheer: 800, step: 90, 'step-l': 90, 'step-r': 90, fence: 120, board: 120}, VARY = ['bat', 'edge', 'bounce', 'wall', 'wall-l', 'wall-r', 'catch', 'catch-l', 'catch-r', 'step', 'step-l', 'step-r', 'fence', 'board', 'whoosh'], players = {}, last = {}, loops = {music: 0, campus: 0}; let sfx = .9, room = null, ready = false, awake = true;
const safe = f => { try { return f(); } catch { return null; } };       // sound must never stop the game
export function openSound() { if (ready) return; ready = true; setAudioModeAsync({playsInSilentMode: false}).catch(() => {}); const {music, campus, ...effects} = FILES; room = safe(() => openRoom(effects)); for (const [k, file] of Object.entries(room ? {music, campus} : FILES)) players[k] = safe(() => createAudioPlayer(file, {updateInterval: 60000})); }
export function closeSound() { for (const k of Object.keys(players)) { safe(() => players[k].remove()); delete players[k]; } room?.close(); room = null; ready = false; hush(); }
// x: metres to the side, + is right. No two hits sound quite the same, because the speed changes a little.
export function play(name, volume = 1, distance = 0, x = 0) {
  if (!room && Math.abs(x) > 2 && FILES[`${name}-l`]) name += x < 0 ? '-l' : '-r';
  const p = players[name], now = Date.now(), v = Math.min(1, volume) * sfx / (1 + distance / 14); if (!p && !room || v < .02 || !awake || now - (last[name] || 0) < (GAP[name] || 40)) return; last[name] = now;
  if (room) { safe(() => room.play(name, Math.min(1, volume) * sfx, VARY.includes(name) ? .93 + Math.random() * .14 : 1, distance, x)); return; }
  safe(() => { p.volume = v; if (VARY.includes(name)) { p.shouldCorrectPitch = false; p.setPlaybackRate(.93 + Math.random() * .14); } p.seekTo(0); p.play(); });
}
function loop(name, volume) { const p = players[name], v = awake ? volume : 0; if (!p || v === loops[name]) return; const was = loops[name]; loops[name] = v; safe(() => { p.loop = true; p.volume = v; if (v && !was) p.play(); else if (!v) p.pause(); }); }
let mood = {menu: true, music: .4};
function refresh() { loop('music', mood.menu ? mood.music * .7 : 0); loop('campus', mood.menu ? 0 : sfx * .5); }
export function levels(settings, menu) { sfx = settings.sound; mood = {menu, music: settings.music}; refresh(); }
export function wake(on) { awake = on; if (!on) hush(); room?.wake(on); refresh(); }
// Commentary in the phone's own voice.
export function say(text) { if (!text || !awake || sfx < .02) return; hush(); safe(() => { Speech.speak(text, {language: 'en', rate: 1.08, volume: Math.min(1, sfx + .1)}); }); }
export function hush() { safe(() => Speech.stop()?.catch(() => {})); }
