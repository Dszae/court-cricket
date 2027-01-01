import {useCallback, useEffect, useRef, useState} from 'react';
import {Animated, AppState, BackHandler, Platform, StyleSheet, View, useWindowDimensions} from 'react-native';
import {StatusBar} from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import {useKeepAwake} from 'expo-keep-awake';
import {useFonts, BarlowCondensed_500Medium, BarlowCondensed_600SemiBold, BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold} from '@expo-google-fonts/barlow-condensed';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {Stage} from './src/stage';
import {MODES, newSolo} from './src/scoring';
import {mySide, report as tableUp} from './src/cup';
import {closing, lineFor} from './src/commentary';
import {current, overs} from './src/rules';
import {KEY, OLD, empty, record, recordMatch, repair} from './src/career';
import {closeSound, hush, levels, openSound, play, say, wake} from './src/sound';
import {Bar, C, Go, T} from './src/ui/parts';
import {Awards, Card, Cup, Menu, Player, Settings, Setup, Stats} from './src/ui/screens';
import {Break, Hud, Paused} from './src/ui/hud';

const START = Platform.OS === 'web' && globalThis.matchMedia?.('(pointer: fine)').matches ? 'high' : 'medium', LOWER = {high: 'medium', medium: 'low'};       // where Auto begins: a computer with a mouse can do more than a phone
const FLICK = 22, SLOW = 45;      // points of movement that count as a swipe; frames a second that count as slow
const CALLS = {bowled: 'BOWLED', caught: 'CAUGHT', side: 'OUT', lbw: 'LBW', runout: 'RUN OUT', stumped: 'STUMPED', hitwicket: 'HIT WICKET'}, SIGNS = {wide: 'WIDE', noball: 'NO BALL'}, CLEAR = {call: null, report: null, thrown: null, replay: false, panel: null, letgo: null, state: null};
function Game() {
  useKeepAwake(); const {width, height} = useWindowDimensions();
  const [save, setSave] = useState(null), [part, setPart] = useState(0), [screen, setScreen] = useState('loading'), [error, setError] = useState(null), [mode, setMode] = useState('six'), [paused, setPaused] = useState(false), [auto, setAuto] = useState(START), [attempt, setAttempt] = useState(0);
  const [score, setScore] = useState({innings: newSolo(), game: null, mine: true}), [seen, setSeen] = useState(CLEAR), [intro, setIntro] = useState(null), [end, setEnd] = useState(null), [type, setType] = useState(null), [speed, setSpeed] = useState(null);       // seen: what the screen shows about this ball
  const match = useRef(null), touch = useRef(null), kept = useRef(null), now = useRef({}), slow = useRef(0), options = useRef({}), [cut] = useState(() => new Animated.Value(0)), playing = screen === 'play', settings = save?.settings, show = change => setSeen(was => ({...was, ...change}));
  useEffect(() => { kept.current = save; now.current = {screen, mode, paused, playing}; });

  const keep = useCallback(next => { kept.current = next; setSave(next); AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {}); }, []);
  const set = change => keep({...kept.current, settings: {...kept.current.settings, ...change}}), change = c => keep({...kept.current, ...c});
  useEffect(() => { Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(OLD)]).then(([a, b]) => setSave(repair(a, b)), () => setSave(empty())); openSound(); return closeSound; }, []);
  useEffect(() => { if (settings) levels(settings, !playing); }, [settings, playing]);
  // The match reads its choices directly, so nothing has to be passed on every frame.
  const apply = useCallback(m => { const v = kept.current; if (!m || !v) return; m.replays = v.settings.replays; m.view.high = v.settings.camera === 'high'; m.view.shaky = v.settings.shake; m.manual = v.settings.running === 'manual'; if (m.phase === 'menu') m.lit(v.settings.light); m.wear({kit: v.kit, bat: v.bat, skin: v.skin}); }, []);
  useEffect(() => { apply(match.current); }, [settings, save?.kit, save?.bat, save?.skin, apply]);       // not on every save: a saved ball would dress the next batter while the last one walks off
  useEffect(() => { if (match.current) match.current.idle = !['menu', 'play', 'over', 'loading'].includes(screen); }, [screen]);       // full pages cover the court, so it isn't drawn behind them
  const hold = useCallback(on => { setPaused(on); if (on) hush(); const m = match.current; if (!m) return; m.hold = on; if (!on && m.phase === 'ready' && m.bowling) m.aim(); }, []);
  const menu = useCallback(() => { const m = match.current; if (m) { m.stop(); m.lit(kept.current.settings.light); } hush(); hold(false); setIntro(null); setSeen(CLEAR); setScreen('menu'); }, [hold]);
  useEffect(() => {
    const a = AppState.addEventListener('change', s => { wake(s === 'active'); if (s !== 'active' && now.current.playing) hold(true); });
    const b = BackHandler.addEventListener('hardwareBackPress', () => { const {screen: at, playing: on, paused: held} = now.current; if (on) { hold(!held); return true; } if (at === 'menu' || at === 'loading') return false; menu(); return true; });
    return () => { a.remove(); b.remove(); };
  }, [hold, menu]);

  const buzz = strong => { if (Platform.OS !== 'web' && kept.current?.settings.haptics) Haptics.impactAsync(strong ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };
  const wipe = useCallback(() => { cut.setValue(1); Animated.timing(cut, {toValue: 0, duration: 260, useNativeDriver: true}).start(); }, [cut]);
  // Saves the game that just ended. A tournament match also moves the table on.
  const finish = useCallback(({innings, game, mode: m, level}) => {
    const was = kept.current; let next = was, earned = [], champion = false;
    if (game) {
      const won = game.result.winner === null ? null : game.result.winner === 0;
      if (m === 'cup' && was.cup) { const by = i => game.innings[game.batting.indexOf(i)], balls = s => s.over.how === 'allout' ? s.overs * 6 : s.balls, cup = tableUp(was.cup, {runs: [by(0).score, by(1).score], balls: [balls(by(0)), balls(by(1))], won}); champion = cup.champion === 0; next = {...was, cup}; }
      next = {...next, game: null};
      ({save: next, earned} = recordMatch(next, game, {mode: m, level, champion}, Date.now())); if (was.settings.commentary) say(closing(game));
    } else ({save: next, earned} = record(was, innings, Date.now()));
    setEnd({innings, game, mode: m, earned, champion, best: m === 'six' && innings.score > was.career.highest, row: next === was ? null : next.history[0]}); if (next !== was) keep(next); setSeen(CLEAR); setIntro(null); setScreen('over');
  }, [keep]);
  const tell = (kind, d) => {
    if (kind === 'score') { setScore(d); if (d.game) change({game: {mode: match.current.mode, options: options.current, game: d.game}}); }
    else if (kind === 'intro') { wipe(); setSeen(CLEAR); const s = current(d); setIntro([`${d.teams[0].name} v ${d.teams[1].name}`, s.balls || d.innings.length > 1 ? `${s.side} ${s.score}-${s.wickets} after ${overs(s.balls)} overs` : s.target ? `Target ${s.target} from ${s.overs * 6} balls` : `${s.side} bat first. ${s.overs} over${s.overs > 1 ? 's' : ''} a side.`]); play('cheer', .5); }
    else if (kind === 'ready') { wipe(); if (match.current.kind === 'match') setIntro(null); show({...CLEAR, state: 'ready', panel: null}); }
    else if (kind === 'choose') { wipe(); setIntro(null); setSeen({...CLEAR, panel: {kind, list: d}}); }
    else if (kind === 'aim') { wipe(); setIntro(null); setSeen({...CLEAR, panel: {kind, ...d}}); }
    else if (kind === 'runup') show({panel: {kind, ms: d * 1000}}); else if (kind === 'letgo') { show({letgo: d}); buzz(false); }
    else if (kind === 'break') { wipe(); setSeen({...CLEAR, panel: {kind}}); play('cheer', .5); }
    else if (kind === 'bowled') { setIntro(null); show({panel: null, state: 'live', thrown: `${d.noball ? 'No-ball. ' : ''}${d.name}, ${Math.round(d.pace * 3.6)} km/h`}); play('whoosh', .7, 10); }
    else if (kind === 'swing') play('whoosh', .5);
    else if (kind === 'bounce') play('bounce', d.force / 9, d.away, d.x);
    else if (kind === 'wall') play(d.what === 'fence' || d.what === 'board' ? d.what : 'wall', d.force / 14, d.away, d.x); else if (kind === 'rim') play('rim', .3 + d.force / 14, d.away, d.x); else if (kind === 'body') play('catch', d.force / 14, d.away, d.x);
    else if (kind === 'step') play('step', .55, d.away, d.x); else if (kind === 'throw') play('whoosh', .35, d.away, d.x);
    else if (kind === 'roll') { if (d.speed > 2.5) play('roll', d.speed / 14, d.away, d.x); }
    else if (kind === 'bat' || kind === 'edge') { play(kind, .45 + d.force / 40, d.away, d.x); buzz(d.middle > .7); }
    else if (kind === 'stumps') { play('stumps', 1, d.away, d.x); buzz(true); } else if (kind === 'catch') play('catch', d.soft ? .5 : 1, d.away, d.x); else if (kind === 'drop') play('groan', .5);
    else if (kind === 'replay') { wipe(); show({call: null, report: null, replay: true}); }
    else if (kind === 'result') {
      const ours = d.mine, sum = d.runs ? `${d.runs} run${d.runs > 1 ? 's' : ''}` : 'No run', big = d.lost ? CALLS[d.how] || 'OUT' : d.six ? 'SIX' : d.runs === 4 && d.boundary ? 'FOUR' : d.extra ? SIGNS[d.extra] : sum, grand = big === 'SIX' || big === 'FOUR', bad = '#ff7a5c';
      show({call: {id: Math.random(), big, grand, tone: big === 'SIX' ? C.line : big === 'FOUR' ? C.key : d.lost ? ours ? bad : C.line : C.chalk, timing: ours ? d.timing : '', small: d.fifty ? `Fifty for ${d.fifty.name}` : d.lost ? d.game && d.how !== 'side' ? `${d.why}. ${d.batter} ${d.innings.batters.find(b => b.name === d.batter)?.runs ?? ''}` : d.why : big === 'SIX' ? d.why || `${d.hit.distance.toFixed(0)} metres` : d.extra && d.runs ? sum : d.hit?.dropped ? 'Dropped!' : d.how === 'bye' ? 'Byes' : d.how === 'legBye' ? 'Leg byes' : ''},
        report: {shot: ours || d.shot !== 'No shot' ? d.shot : 'Left alone', ball: `${d.thrown.name}, ${Math.round(d.thrown.pace * 3.6)} km/h`, hit: d.hit, why: d.why || sum, error: ours ? d.error : null}, thrown: null});
      if (grand) { play(big === 'SIX' ? 'six' : 'four', .8); play('cheer', big === 'SIX' ? 1 : .6); buzz(true); } else if (d.lost) play(ours ? 'groan' : 'cheer'); if (kept.current.settings.commentary) say(lineFor(d));
    } else if (kind === 'over') finish(d);
  };
  const ready = m => { match.current = m; m.lit(kept.current.settings.light); apply(m); setScreen('menu'); };
  // Drops to the lower picture size once, and only between games.
  const pace = s => { console.log(`frames ${s.fps.toFixed(0)}/s, work ${s.work.toFixed(1)} ms, ${s.calls} draws, ${s.triangles} triangles`); if (settings?.fps) setSpeed(s); slow.current = s.fps < SLOW ? slow.current + 1 : 0; if (slow.current > 2 && settings?.quality === 'auto' && LOWER[auto] && screen === 'menu') { slow.current = 0; setAuto(LOWER[auto]); setScreen('loading'); } };
  const begin = (m, more = {}, game) => {
    const now_ = kept.current.settings, solo = MODES[m].kind === 'solo', o = {level: now_.level, overs: now_.overs, ...more}; options.current = o; setMode(m); setPaused(false); setSeen(CLEAR); setScreen('play'); const g = match.current; g.hold = false; g.idle = false; g.practice.type = type; g.lit(now_.light); g.start({mode: m, ...o, game});
    if (solo) setIntro({six: ['Six balls to hit a six', 'Over the front line. Never over the Library or H Block.'], time: ['Two minutes', 'Score all you can. A wicket costs ten seconds.'], practice: ['Practice', 'Swipe up to loft, down to keep it low, tap to defend.']}[m]);
  };
  const resume = () => { const g = kept.current.game; begin(g.mode, g.options, g.game); };
  const again = () => { if (mode === 'cup') { menu(); setScreen('cup'); return; } const o = options.current; begin(mode, o.teams ? {...o, teams: [mySide(kept.current.name, kept.current.kit), o.teams[1]], first: mode === 'match' ? 0 : 1 - o.first} : o); };
  const quit = () => { hold(false); const g = match.current; if (mode === 'practice' && g.innings.balls) g.finish(); else menu(); };
  // The shot starts as soon as the finger has clearly moved, not when it lifts, so timing feels exact.
  const flick = e => {
    const t = touch.current, g = match.current, {pageX, pageY} = e.nativeEvent; if (!t || !g) return; if (g.phase === 'aim') return g.point(pageX / width * 2 - 1, 1 - pageY / height * 2); if (t.used) return; const dx = pageX - t.x, dy = pageY - t.y, far = Math.hypot(dx, dy); if (far < FLICK) return;
    t.used = true; const a = Math.atan2(dx, Math.abs(dy)); g.swing({aim: a * (.5 + .5 * Math.abs(a) / (Math.PI / 2)), loft: dy < 0, power: .9 + Math.min(.1, far / Math.max(8, Date.now() - t.at) * .08)});
  };
  const press = e => { touch.current = {x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at: Date.now()}; const g = match.current; if (g?.phase === 'aim') flick(e); else if (g?.phase === 'ready' && g.bowling) { g.letGo(); touch.current.used = true; } };
  const lift = e => { flick(e); const t = touch.current, g = match.current; if (t && !t.used && g && g.phase !== 'aim') { t.used = true; if (g.phase === 'ball') g.swing({defend: true}); else g.skip(); } };
  const quality = settings?.quality === 'auto' ? auto : settings?.quality, back = () => setScreen('menu'), box = {save, onBack: back};

  return <View style={s.fill}><StatusBar hidden />
    {settings && !error && <Stage key={`${quality}-${attempt}`} quality={quality} onPart={setPart} onReady={ready} onError={setError} onTell={tell} onSpeed={pace} />}
    <Animated.View style={[StyleSheet.absoluteFill, {backgroundColor: C.ink, opacity: cut}]} pointerEvents="none" />
    {playing && <><View style={StyleSheet.absoluteFill} accessibilityLabel="Pitch. Swipe up to loft the ball, down to keep it low, tap to defend." onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false} onResponderGrant={press} onResponderMove={flick} onResponderRelease={lift} />
      {(seen.panel?.kind === 'break' ? <Break game={score.game} onNext={() => match.current.resume()} /> : <Hud {...score} {...seen} intro={paused ? null : intro} practice={mode === 'practice' ? type : undefined} onPractice={k => { setType(k); match.current.practice.type = k; }} onPause={() => hold(true)} onMatch={(act, v) => match.current[act](v)} speed={settings.fps ? speed : null} />)}{paused && <Paused game={score.game} practice={mode === 'practice' && score.innings.balls > 0} onResume={() => hold(false)} onQuit={quit} />}</>}
    {screen === 'menu' && <Menu save={save} go={setScreen} onResume={resume} />}{MODES[screen] && screen !== 'cup' && <Setup key={screen} mode={screen} save={save} set={set} onBack={back} onStart={o => begin(screen, o)} />}{screen === 'cup' && <Cup {...box} set={set} keep={change} onResume={resume} onStart={o => begin('cup', o)} />}
    {screen === 'stats' && <Stats {...box} />}{screen === 'awards' && <Awards {...box} />}{screen === 'player' && <Player {...box} wear={change} />}
    {screen === 'settings' && <Settings {...box} speed={speed} set={c => { if (c.quality && (c.quality === 'auto' ? auto : c.quality) !== quality) setScreen('loading'); set(c); }} reset={keep} />}
    {screen === 'over' && end && <Card {...end} onAgain={again} onMenu={menu} />}
    {(screen === 'loading' || error) && <View style={[StyleSheet.absoluteFill, s.load]}><T size={56} weight={800}>Court Cricket</T>{error ? <><T size={18} color={C.dim} style={{textAlign: 'center'}}>{`The 3D view could not start on this phone.\n${error}`}</T><Go title="Try again" onPress={() => { setError(null); setAttempt(attempt + 1); }} /></> : <View style={{width: 220}}><Bar part={part} /></View>}</View>}
  </View>;
}
export default function App() { const [ok, failed] = useFonts({BarlowCondensed_500Medium, BarlowCondensed_600SemiBold, BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold}); return <SafeAreaProvider style={s.fill}>{(ok || failed) && <Game />}</SafeAreaProvider>; }
const s = StyleSheet.create({fill: {flex: 1, backgroundColor: C.ink}, load: {backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 24}});
