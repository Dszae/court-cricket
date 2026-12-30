import {useCallback, useEffect, useRef, useState} from 'react';
import {AppState, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions} from 'react-native';
import {GLView} from 'expo-gl';
import {StatusBar} from 'expo-status-bar';
import {setAudioModeAsync, useAudioPlayer} from 'expo-audio';
import * as Haptics from 'expo-haptics';
import {useKeepAwake} from 'expo-keep-awake';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {SafeAreaProvider, useSafeAreaInsets} from 'react-native-safe-area-context';
import * as THREE from 'three';
import {info, loadAll} from './src/files';
import {Match} from './src/match';
import {newInnings} from './src/physics';

const BEST = 'court-cricket-best', FLICK = 22;      // points of movement that count as a swipe
const buzz = style => { if (Platform.OS !== 'web') Haptics.impactAsync(style).catch(() => {}); };

function makeRenderer(gl) {
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  // three expects a page canvas. This is the part of one it touches.
  const canvas = Platform.OS === 'web' ? gl.canvas : {width: w, height: h, style: {}, addEventListener() {}, removeEventListener() {}, clientWidth: w, clientHeight: h, getContext: () => gl};
  const renderer = new THREE.WebGLRenderer({canvas, context: gl, antialias: true});
  renderer.debug.checkShaderErrors = Platform.OS === 'web';      // expo-gl prints empty warnings otherwise
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  return renderer;
}

function Game() {
  useKeepAwake();
  const inset = useSafeAreaInsets(), {width, height} = useWindowDimensions();
  const [part, setPart] = useState(0), [phase, setPhase] = useState('loading'), [innings, setInnings] = useState(newInnings()), [best, setBest] = useState(0), [call, setCall] = useState(null), [pace, setPace] = useState(null), [quiet, setQuiet] = useState(false), [error, setError] = useState(null);
  const match = useRef(null), touch = useRef(null), alive = useRef(true), paused = useRef(false), mute = useRef(false), record = useRef(0);
  const sounds = {bat: useAudioPlayer(require('./assets/sound/bat.wav')), bounce: useAudioPlayer(require('./assets/sound/bounce.wav')), stumps: useAudioPlayer(require('./assets/sound/stumps.wav')), cheer: useAudioPlayer(require('./assets/sound/cheer.wav')), groan: useAudioPlayer(require('./assets/sound/groan.wav'))};
  const play = useRef(() => {});
  useEffect(() => { play.current = (name, volume = 1) => { if (mute.current) return; const p = sounds[name]; try { p.volume = Math.min(1, volume); p.seekTo(0); p.play(); } catch {} }; });

  useEffect(() => {
    setAudioModeAsync({playsInSilentMode: false}).catch(() => {});
    AsyncStorage.getItem(BEST).then(v => { record.current = Number(v) || 0; setBest(record.current); }).catch(() => {});
    const sub = AppState.addEventListener('change', s => { paused.current = s !== 'active'; });
    return () => { alive.current = false; sub.remove(); };
  }, []);

  const tell = useCallback((kind, d) => {
    if (kind === 'innings') setInnings(d);
    else if (kind === 'ready') { setPhase('play'); setCall(null); setPace(null); }
    else if (kind === 'bowled') setPace(`${Math.round(d.pace * 3.6)} km/h`);
    else if (kind === 'bounce') play.current('bounce', d.force / 9);
    else if (kind === 'bat') { play.current('bat', .35 + d.force / 45); buzz(d.middle > .7 ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light); }
    else if (kind === 'stumps') play.current('stumps');
    else if (kind === 'result') {
      setInnings(d.innings);
      if (d.innings.score > record.current) { record.current = d.innings.score; setBest(d.innings.score); AsyncStorage.setItem(BEST, String(d.innings.score)).catch(() => {}); }
      const ms = d.early === null ? null : Math.round(Math.abs(d.early) * 1000), timing = ms === null ? 'No shot played' : ms < 20 ? 'Perfect timing' : `${ms} ms ${d.early > 0 ? 'early' : 'late'}`;
      const out = !!d.innings.over;
      setCall({big: d.runs === 6 ? 'SIX' : d.runs === 4 ? 'FOUR' : d.runs ? `${d.runs} RUN${d.runs > 1 ? 'S' : ''}` : 'OUT', small: d.runs === 6 ? '6 fresh balls' : out ? d.innings.over : '', timing, out: !d.runs});
      if (d.runs >= 4) play.current('cheer', d.runs === 6 ? 1 : .55); else if (!d.runs) play.current('groan');
    } else if (kind === 'over') setPhase('over');
  }, []);

  const onContext = useCallback(async gl => {
    try {
      const assets = await loadAll(setPart); if (!alive.current) return;
      const renderer = makeRenderer(gl), m = match.current = new Match(renderer, assets, info, tell); if (Platform.OS === 'web') globalThis.match = m;
      m.gl = gl; m.size(gl.drawingBufferWidth, gl.drawingBufferHeight); let last = 0, slow = 0, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const frame = now => {
        if (!alive.current) return; requestAnimationFrame(frame);
        const dt = last ? (now - last) / 1000 : 1 / 60; last = now; if (paused.current || m.hold) return;
        if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) { w = gl.drawingBufferWidth; h = gl.drawingBufferHeight; renderer.setSize(w, h, false); m.size(w, h); }
        // Older phones get a smaller shadow picture when frames stay slow.
        slow = dt > .03 && dt < .5 ? slow + 1 : Math.max(0, slow - .5);
        if (slow > 90 && m.sun.shadow.mapSize.x > 1024) { m.sun.shadow.mapSize.set(1024, 1024); m.sun.shadow.map?.dispose(); m.sun.shadow.map = null; slow = 0; }
        m.update(dt); gl.endFrameEXP();
      };
      m.update(1 / 60); gl.endFrameEXP(); setPhase('menu'); requestAnimationFrame(frame);
    } catch (e) { console.error(e); setError(String(e?.message || e)); }
  }, [tell]);

  const start = () => { buzz(Haptics.ImpactFeedbackStyle.Light); setPhase('play'); match.current.start(); };
  // The shot starts as soon as the finger has clearly moved, not when it lifts, so timing feels exact.
  const flick = e => {
    const t = touch.current; if (!t || t.used) return;
    const dx = e.nativeEvent.pageX - t.x, dy = e.nativeEvent.pageY - t.y, far = Math.hypot(dx, dy); if (far < FLICK) return;
    t.used = true; const loft = dy < 0, off = Math.atan2(dx, Math.abs(dy)), speed = far / Math.max(8, Date.now() - t.at);
    match.current?.swing({aim: off * .6, loft, power: .86 + Math.min(.14, speed * .12)});
  };
  const pad = {paddingTop: inset.top + 10, paddingBottom: inset.bottom + 12, paddingLeft: inset.left + 16, paddingRight: inset.right + 16}, small = height < 420;

  return <View style={s.fill}>
    <StatusBar hidden />
    <GLView style={s.fill} msaaSamples={4} onContextCreate={onContext} />
    <View style={StyleSheet.absoluteFill} accessibilityLabel="Cricket pitch. Swipe up to loft the ball, swipe down to play along the ground."
      onStartShouldSetResponder={() => phase === 'play'} onMoveShouldSetResponder={() => phase === 'play'} onResponderTerminationRequest={() => false}
      onResponderGrant={e => { touch.current = {x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at: Date.now()}; }} onResponderMove={flick} onResponderRelease={flick} />
    {phase === 'play' && <View style={[StyleSheet.absoluteFill, pad]} pointerEvents="box-none">
      <View style={s.row} pointerEvents="box-none">
        <View style={s.board} accessible accessibilityLabel={`${innings.score} runs, ${innings.sixes} sixes, ${innings.left} balls left`}>
          <Text style={s.score}>{innings.score}</Text>
          <View><View style={s.balls}>{Array.from({length: 6}, (_, i) => <View key={i} style={[s.dot, i < innings.left && s.dotOn]} />)}</View>
            <Text style={s.need}>{innings.left === 1 ? 'Last ball, hit a six' : `${innings.left} balls to hit a six`}</Text></View>
        </View>
        <View style={s.row}>{pace && <Text style={s.pace}>{pace}</Text>}
          <Pressable style={s.round} hitSlop={8} accessibilityRole="button" accessibilityLabel={quiet ? 'Turn sound on' : 'Turn sound off'} onPress={() => { mute.current = !quiet; setQuiet(!quiet); }}><Text style={s.roundText}>{quiet ? 'Muted' : 'Sound'}</Text></Pressable></View>
      </View>
      <View style={s.middle} pointerEvents="none">{call && <><Text style={[s.big, call.out && s.bigOut]}>{call.big}</Text>{!!call.small && <Text style={s.small}>{call.small}</Text>}<Text style={s.timing}>{call.timing}</Text></>}</View>
      {!call && innings.balls < 2 && <Text style={s.tip} pointerEvents="none">Swipe up to loft it, down to keep it on the ground. Hit over the front line, never the sides.</Text>}
    </View>}
    {(phase === 'menu' || phase === 'over') && <View style={[StyleSheet.absoluteFill, pad, s.menu]}>
      <View style={[s.panel, {width: Math.min(400, width - 40)}, small && {paddingVertical: 14}]}>
        {phase === 'menu' ? <><Text style={[s.title, small && {fontSize: 30}]}>Court Cricket</Text><Text style={s.place}>Basketball court, Thapathali Campus</Text>
          <Text style={s.rule}>One over to hit a six. Every six gives you six fresh balls. Hit over the front line. A dot ball is out, and so is anything over the side lines.</Text></>
          : <><Text style={s.place}>{innings.over}</Text><View style={s.final}><Text style={[s.title, {fontSize: small ? 46 : 60}]}>{innings.score}</Text><Text style={s.rule}>{`runs from ${innings.balls} ball${innings.balls === 1 ? '' : 's'}\n${innings.sixes} six${innings.sixes === 1 ? '' : 'es'}`}</Text></View></>}
        <Pressable style={({pressed}) => [s.go, pressed && {opacity: .8}]} accessibilityRole="button" onPress={start}><Text style={s.goText}>{phase === 'menu' ? 'Bat' : 'Bat again'}</Text></Pressable>
        <Text style={s.best}>{best ? `Best ${best}` : 'No score yet'}</Text>
      </View>
    </View>}
    {(phase === 'loading' || error) && <View style={[StyleSheet.absoluteFill, s.load]}><Text style={s.title}>Court Cricket</Text>
      {error ? <Text style={s.rule}>{`The 3D view could not start on this device.\n${error}`}</Text> : <View style={s.bar}><View style={[s.fillBar, {width: `${Math.round(part * 100)}%`}]} /></View>}</View>}
  </View>;
}

export default function App() { return <SafeAreaProvider><Game /></SafeAreaProvider>; }

const ink = '#0d1f33', cream = '#f8f4e8', gold = '#f2c230', red = '#c5232b', shade = {textShadowColor: '#0009', textShadowRadius: 8, textShadowOffset: {width: 0, height: 2}};
const s = StyleSheet.create({
  fill: {flex: 1, backgroundColor: ink}, row: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10},
  board: {flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#0d1f33e0', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14},
  score: {color: cream, fontSize: 38, fontWeight: '800', fontVariant: ['tabular-nums']}, balls: {flexDirection: 'row', gap: 6}, dot: {width: 13, height: 13, borderRadius: 7, borderWidth: 1.5, borderColor: '#ffffff66'}, dotOn: {backgroundColor: red, borderColor: '#ff8f86'},
  need: {color: '#d5dde6', fontSize: 13, marginTop: 5}, pace: {color: cream, fontSize: 16, fontWeight: '700', backgroundColor: '#0d1f33e0', borderRadius: 10, overflow: 'hidden', paddingVertical: 12, paddingHorizontal: 14, fontVariant: ['tabular-nums']},
  round: {minHeight: 44, justifyContent: 'center', backgroundColor: '#0d1f33e0', borderRadius: 10, paddingHorizontal: 14}, roundText: {color: cream, fontSize: 14, fontWeight: '600'},
  middle: {flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 40}, big: {color: gold, fontSize: 76, fontWeight: '900', letterSpacing: 2, ...shade}, bigOut: {color: '#ff6a5e'}, small: {color: cream, fontSize: 20, fontWeight: '700', ...shade}, timing: {color: cream, fontSize: 15, marginTop: 4, ...shade},
  tip: {alignSelf: 'center', textAlign: 'center', color: cream, fontSize: 15, backgroundColor: '#0d1f33d0', borderRadius: 10, overflow: 'hidden', paddingVertical: 9, paddingHorizontal: 16},
  menu: {justifyContent: 'flex-end', alignItems: 'center'}, panel: {backgroundColor: '#0d1f33ea', borderRadius: 14, padding: 24}, title: {color: cream, fontSize: 38, fontWeight: '900', letterSpacing: -.5}, place: {color: gold, fontSize: 15, fontWeight: '600', marginTop: 2}, rule: {color: '#d5dde6', fontSize: 15, lineHeight: 21, marginTop: 10},
  final: {flexDirection: 'row', alignItems: 'center', gap: 16}, go: {backgroundColor: gold, borderRadius: 10, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 16}, goText: {color: ink, fontSize: 19, fontWeight: '800'}, best: {color: '#d5dde6', fontSize: 14, marginTop: 10, textAlign: 'center'},
  load: {backgroundColor: ink, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 24}, bar: {width: 220, height: 6, borderRadius: 3, backgroundColor: '#ffffff22', overflow: 'hidden'}, fillBar: {height: 6, backgroundColor: gold},
});
