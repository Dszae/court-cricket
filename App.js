import {useCallback, useEffect, useRef, useState} from 'react';
import {Animated, AppState, BackHandler, Platform, StyleSheet, View} from 'react-native';
import {StatusBar} from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import {useKeepAwake} from 'expo-keep-awake';
import {useFonts, BarlowCondensed_500Medium, BarlowCondensed_600SemiBold, BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold} from '@expo-google-fonts/barlow-condensed';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {Stage} from './src/stage';
import {MODES, newSolo} from './src/scoring';
import {KEY, OLD, empty, record, repair} from './src/career';
import {TIMES} from './src/light';
import {closeSound, levels, openSound, play, wake} from './src/sound';
import {Bar, C, Go, T} from './src/ui/parts';
import {Awards, Card, Kit, Menu, Settings, Setup, Stats} from './src/ui/screens';
import {Hud, Paused} from './src/ui/hud';

const FLICK = 22, SLOW = 45;      // points of movement that count as a swipe; frames a second that count as slow
const CALLS = {bowled: 'BOWLED', caught: 'CAUGHT', side: 'OUT'};
function Game() {
  useKeepAwake();
  const [save, setSave] = useState(null), [part, setPart] = useState(0), [screen, setScreen] = useState('loading'), [error, setError] = useState(null), [mode, setMode] = useState('six'), [paused, setPaused] = useState(false), [auto, setAuto] = useState('medium'), [attempt, setAttempt] = useState(0);
  const [innings, setInnings] = useState(newSolo()), [call, setCall] = useState(null), [report, setReport] = useState(null), [thrown, setThrown] = useState(null), [replay, setReplay] = useState(false), [intro, setIntro] = useState(null), [end, setEnd] = useState({earned: [], best: false}), [type, setType] = useState(null), [speed, setSpeed] = useState(null);
  const match = useRef(null), touch = useRef(null), kept = useRef(null), now = useRef({}), slow = useRef(0), [cut] = useState(() => new Animated.Value(0)), playing = screen === 'play', settings = save?.settings;
  useEffect(() => { kept.current = save; now.current = {screen, mode, paused, playing}; });

  const keep = useCallback(next => { kept.current = next; setSave(next); AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {}); }, []);
  const set = change => keep({...kept.current, settings: {...kept.current.settings, ...change}});
  useEffect(() => { Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(OLD)]).then(([a, b]) => setSave(repair(a, b)), () => setSave(empty())); openSound(); return closeSound; }, []);
  useEffect(() => { if (settings) levels(settings, !playing); }, [settings, playing]);
  // The match reads its choices directly, so nothing has to be passed on every frame.
  const apply = useCallback(m => { const v = kept.current; if (!m || !v) return; m.replays = v.settings.replays; m.view.high = v.settings.camera === 'high'; m.view.shaky = v.settings.shake; m.court.at((TIMES[v.settings.light] || TIMES.afternoon)[1]); m.wear(v.kit, v.bat); }, []);
  useEffect(() => { apply(match.current); }, [save, apply]);
  useEffect(() => { if (match.current) match.current.idle = !['menu', 'play', 'over', 'loading'].includes(screen); }, [screen]);       // full pages cover the court, so it isn't drawn behind them
  const hold = useCallback(on => { setPaused(on); if (match.current) match.current.hold = on; }, []);
  useEffect(() => {
    const a = AppState.addEventListener('change', s => { wake(s === 'active'); if (s !== 'active' && now.current.playing) hold(true); });
    const b = BackHandler.addEventListener('hardwareBackPress', () => { const {screen: at, playing: on, paused: held} = now.current; if (on) { hold(!held); return true; } if (at === 'menu' || at === 'loading') return false; match.current?.stop(); setScreen('menu'); return true; });
    return () => { a.remove(); b.remove(); };
  }, [hold]);

  const buzz = strong => { if (Platform.OS !== 'web' && kept.current?.settings.haptics) Haptics.impactAsync(strong ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };
  const wipe = useCallback(() => { cut.setValue(1); Animated.timing(cut, {toValue: 0, duration: 260, useNativeDriver: true}).start(); }, [cut]);
  const finish = useCallback(i => { const was = kept.current, {save: next, earned} = record(was, i, Date.now()); setEnd({earned, best: i.mode === 'six' && i.score > was.career.highest}); if (next !== was) keep(next); setReplay(false); setCall(null); setReport(null); setScreen('over'); }, [keep]);
  const tell = (kind, d) => {
    if (kind === 'innings') setInnings(d);
    else if (kind === 'ready') { wipe(); setCall(null); setReport(null); setThrown(null); setReplay(false); }
    else if (kind === 'bowled') { setIntro(null); setThrown(`${d.name}, ${Math.round(d.pace * 3.6)} km/h`); play('whoosh', .7); }
    else if (kind === 'swing') play('whoosh', .5);
    else if (kind === 'bounce') play('bounce', d.force / 9, d.at ? Math.abs(d.at[2]) : 0);
    else if (kind === 'wall') play('wall', d.force / 14, 8);
    else if (kind === 'roll') { if (d > 2.5) play('roll', d / 14, 5); }
    else if (kind === 'bat' || kind === 'edge') { play(kind, .35 + d.force / 45); buzz(d.middle > .7); }
    else if (kind === 'stumps') play('stumps'); else if (kind === 'catch') play('catch', 1, 6);
    else if (kind === 'replay') { wipe(); setCall(null); setReplay(true); }
    else if (kind === 'result') {
      setInnings(d.innings); const big = d.runs === 6 ? 'SIX' : d.runs === 4 ? 'FOUR' : d.kind === 'wide' ? 'WIDE' : d.lost ? CALLS[d.how] || 'OUT' : d.runs ? `${d.runs} run${d.runs > 1 ? 's' : ''}` : 'No run', grand = d.runs >= 4;
      setCall({id: `${d.innings.score}-${d.innings.balls}-${d.innings.extras}`, big, grand, tone: d.runs === 6 ? C.line : d.runs === 4 ? C.key : d.lost ? '#ff7a5c' : C.chalk, timing: d.timing, small: d.runs === 6 ? d.why || `${d.hit.distance.toFixed(0)} metres` : d.hit?.dropped ? 'Dropped!' : d.lost ? d.why : ''});
      setReport({shot: d.shot, ball: `${d.thrown.name}, ${Math.round(d.thrown.pace * 3.6)} km/h`, hit: d.hit, why: d.why});
      if (grand) { play(d.runs === 6 ? 'six' : 'four', .8); play('cheer', d.runs === 6 ? 1 : .6); buzz(true); } else if (d.lost) play('groan');
    } else if (kind === 'over') finish(d);
  };
  const ready = m => { match.current = m; apply(m); setScreen('menu'); };
  // Drops to the lower picture size once, and only between games.
  const pace = s => { console.log(`frames ${s.fps.toFixed(0)}/s, work ${s.work.toFixed(1)} ms, ${s.calls} draws, ${s.triangles} triangles`); if (settings?.fps) setSpeed(s); slow.current = s.fps < SLOW ? slow.current + 1 : 0; if (slow.current > 2 && settings?.quality === 'auto' && auto === 'medium' && screen === 'menu') { slow.current = 0; setAuto('low'); setScreen('loading'); } };
  const begin = m => { const now_ = kept.current.settings; setMode(m); setPaused(false); setReport(null); setScreen('play'); const g = match.current; g.hold = false; g.practice.type = type; g.start({mode: m, level: now_.level, overs: now_.overs}); const i = g.innings; setIntro(m === 'match' ? [`Target ${i.target}`, `${i.overs * 6} balls, ${i.limit} wickets. Over the front line for four and six.`] : m === 'six' ? ['Six balls to hit a six', 'Over the front line. Never over the Library or H Block.'] : ['Practice', 'Swipe up to loft, down to keep it low, tap to defend.']); };
  const menu = () => { match.current?.stop(); hold(false); setIntro(null); setScreen('menu'); };
  const quit = () => { hold(false); if (mode === 'practice' && match.current.innings.balls) { const i = match.current.innings; match.current.stop(); match.current.phase = 'over'; finish(i); } else menu(); };
  // The shot starts as soon as the finger has clearly moved, not when it lifts, so timing feels exact.
  const flick = e => {
    const t = touch.current; if (!t || t.used) return; const dx = e.nativeEvent.pageX - t.x, dy = e.nativeEvent.pageY - t.y, far = Math.hypot(dx, dy); if (far < FLICK) return;
    t.used = true; const a = Math.atan2(dx, Math.abs(dy)); match.current?.swing({aim: a * (.5 + .5 * Math.abs(a) / (Math.PI / 2)), loft: dy < 0, power: .84 + Math.min(.16, far / Math.max(8, Date.now() - t.at) * .13)});
  };
  const lift = e => { flick(e); const t = touch.current; if (t && !t.used) { t.used = true; if (match.current?.phase === 'ball') match.current.swing({defend: true}); else match.current?.skip(); } };
  const quality = settings?.quality === 'auto' ? auto : settings?.quality, back = () => setScreen('menu'), box = {save, onBack: back};

  return <View style={s.fill}><StatusBar hidden />
    {settings && !error && <Stage key={`${quality}-${attempt}`} quality={quality} onPart={setPart} onReady={ready} onError={setError} onTell={tell} onSpeed={pace} />}
    <Animated.View style={[StyleSheet.absoluteFill, {backgroundColor: C.ink, opacity: cut}]} pointerEvents="none" />
    {playing && <><View style={StyleSheet.absoluteFill} accessibilityLabel="Pitch. Swipe up to loft the ball, down to keep it low, tap to defend." onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false} onResponderGrant={e => { touch.current = {x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at: Date.now()}; }} onResponderMove={flick} onResponderRelease={lift} />
      <Hud innings={innings} call={paused ? null : call} report={paused ? null : report} thrown={thrown} replay={replay} intro={paused ? null : intro} practice={mode === 'practice' ? type : undefined} onPractice={k => { setType(k); match.current.practice.type = k; }} onPause={() => hold(true)} speed={settings.fps ? speed : null} />{paused && <Paused practice={mode === 'practice' && innings.balls > 0} onResume={() => hold(false)} onQuit={quit} />}</>}
    {screen === 'menu' && <Menu save={save} go={setScreen} />}{MODES[screen] && <Setup mode={screen} save={save} set={set} onBack={back} onStart={() => begin(screen)} />}
    {screen === 'stats' && <Stats {...box} />}{screen === 'awards' && <Awards {...box} />}{screen === 'kit' && <Kit {...box} wear={c => keep({...save, ...c})} />}
    {screen === 'settings' && <Settings {...box} speed={speed} set={c => { if (c.quality && c.quality !== settings.quality) setScreen('loading'); set(c); }} reset={keep} />}
    {screen === 'over' && <Card innings={innings} {...end} onAgain={() => begin(mode)} onMenu={menu} />}
    {(screen === 'loading' || error) && <View style={[StyleSheet.absoluteFill, s.load]}><T size={56} weight={800}>Court Cricket</T>{error ? <><T size={18} color={C.dim} style={{textAlign: 'center'}}>{`The 3D view could not start on this phone.\n${error}`}</T><Go title="Try again" onPress={() => { setError(null); setAttempt(attempt + 1); }} /></> : <View style={{width: 220}}><Bar part={part} /></View>}</View>}
  </View>;
}
export default function App() { const [ok, failed] = useFonts({BarlowCondensed_500Medium, BarlowCondensed_600SemiBold, BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold}); return <SafeAreaProvider style={s.fill}>{(ok || failed) && <Game />}</SafeAreaProvider>; }
const s = StyleSheet.create({fill: {flex: 1, backgroundColor: C.ink}, load: {backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 24}});
