// Every screen that isn't the game itself.
import {useState} from 'react';
import {Alert, Platform, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Bar, C, Enter, Fact, Go, Line, Page, Pick, Press, T} from './parts';
import {MODES, overs, rate} from '../scoring';
import {ACHIEVEMENTS, BATS, BOARDS, KITS, board, empty, strike} from '../career';
import {LEVELS} from '../config';

const levels = Object.entries(LEVELS).map(([k, l]) => [k, l.name]), hex = c => typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c, H = ({children}) => <T size={22} weight={700} color={C.line} style={{marginTop: 24, marginBottom: 8}}>{children}</T>;

export function Menu({save, go}) {
  const inset = useSafeAreaInsets(), best = save.career.highest, small = [['stats', 'Statistics'], ['awards', 'Achievements'], ['kit', 'Kit and bat'], ['settings', 'Settings']];
  return <View style={[StyleSheet.absoluteFill, s.menu, {paddingTop: inset.top + 22, paddingBottom: inset.bottom + 18}]} pointerEvents="box-none">
    <Enter from={-14}><T size={68} weight={800} style={s.title} accessibilityRole="header">{'Court\nCricket'}</T><View style={s.painted} /><T size={18} weight={600} style={s.shade}>Basketball court, Thapathali Campus</T><T size={16} weight={600} style={s.shade} href="/about">Made by Dipesh Sapkota</T></Enter>
    <Enter style={s.sheet} delay={60}>
      {[['six', best ? `Highest score ${best}` : 'Six balls to hit a six'], ['match', 'Chase a target, with wickets in hand'], ['practice', 'Choose the delivery, no pressure']].map(([k, note], i) => <Press key={k} label={MODES[k].name} onPress={() => go(k)} style={[s.mode, !i && s.first]}><T size={28} weight={700} color={i ? C.chalk : C.ink}>{MODES[k].name}</T><T size={17} color={i ? C.dim : '#3a3110'}>{note}</T></Press>)}
      <View style={s.small}>{small.map(([k, name]) => <Press key={k} onPress={() => go(k)} style={s.link}><T size={18} weight={600}>{name}</T></Press>)}</View>
    </Enter></View>;
}

export function Setup({mode, save, set, onBack, onStart}) {
  const {level, overs: count} = save.settings, l = LEVELS[level];
  return <Page title={MODES[mode].name} onBack={onBack}><T size={19} color={C.dim} style={{marginBottom: 6}}>{MODES[mode].about}</T>
    <H>Difficulty</H><Pick label="Difficulty" options={levels} value={level} onChange={v => set({level: v})} />
    <T size={17} color={C.dim} style={{marginTop: 10}}>{{beginner: 'Slower bowling, mostly full and good length, and plenty of help with timing.', intermediate: 'Swing, spin and yorkers join in. The bowler fields better.', expert: 'Faster and accurate, every kind of ball, no help with timing, and safe hands.'}[level]}</T>
    {mode === 'match' && <><H>Overs</H><Pick label="Overs" options={[[2, '2 overs'], [5, '5 overs']]} value={count} onChange={v => set({overs: v})} /><T size={17} color={C.dim} style={{marginTop: 10}}>{`You have ${count + 1} wickets.`}</T></>}
    <H>How to bat</H>{[['Swipe up', 'Loft it. Lean left or right to aim.'], ['Swipe down', 'Keep it on the ground. Lean left or right to aim.'], ['Tap', 'Defend.'], ['When', 'Just before the ball reaches the bat.']].map(([a, b]) => <View key={a} style={s.how}><T size={18} weight={700} style={{width: 104}}>{a}</T><T size={18} color={C.dim} style={{flex: 1}}>{b}</T></View>)}
    <Go title={mode === 'practice' ? 'Start batting' : `Play on ${l.name}`} onPress={onStart} style={{marginTop: 26}} /></Page>;
}

export function Stats({save, onBack}) {
  const c = save.career, [kind, setKind] = useState('score'), rows = board(save.history, kind), best = board(save.history, 'best')[0];
  return <Page title="Statistics" onBack={onBack}>
    {!c.innings ? <T size={19} color={C.dim}>Nothing here yet. Play a Six Challenge or a Run Chase and it will fill up.</T> : <>
      <Fact name="Runs" value={c.runs} /><Fact name="Highest score" value={c.highest} /><Fact name="Balls faced" value={c.balls} /><Fact name="Average" value={c.wickets ? (c.runs / c.wickets).toFixed(1) : '-'} /><Fact name="Strike rate" value={c.balls ? (c.runs / c.balls * 100).toFixed(1) : '-'} /><Fact name="Sixes" value={c.sixes} /><Fact name="Fours" value={c.fours} /><Fact name="Most sixes in an innings" value={c.mostSixes} /><Fact name="Times out" value={c.wickets} /><Fact name="Innings" value={c.innings} /><Fact name="Run Chases won" value={`${c.won} of ${c.matches}`} />{best && <Fact name="Best innings" value={best.shown} />}
      <H>Leaderboard on this phone</H><Pick label="Leaderboard" options={[['score', 'Score'], ['strike', 'Strike'], ['sixes', 'Sixes'], ['best', 'Best']]} value={kind} onChange={setKind} /><T size={16} color={C.dim} style={{marginTop: 8}}>{BOARDS[kind][0] + (kind === 'strike' ? ', at least 6 balls' : '')}</T>
      {rows.length ? rows.map((r, i) => <View key={i} style={s.row}><T size={20} weight={700} color={i ? C.dim : C.line} style={{width: 30}}>{i + 1}</T><T size={18} style={{flex: 1}}>{`${MODES[r.mode]?.name || r.mode}, ${LEVELS[r.level]?.name || r.level}`}</T><T size={22} weight={700}>{r.shown}</T></View>) : <T size={18} color={C.dim} style={{marginTop: 8}}>No innings long enough yet.</T>}
      <H>Recent innings</H>{save.history.slice(0, 12).map((r, i) => <View key={i} style={s.row}><T size={22} weight={700} style={{width: 84}}>{`${r.score} (${r.balls})`}</T><View style={{flex: 1}}><T size={18}>{MODES[r.mode]?.name || r.mode}</T><T size={16} color={C.dim}>{r.why}</T></View><T size={16} color={C.dim}>{`SR ${strike(r).toFixed(0)}`}</T></View>)}</>}</Page>;
}

export const Awards = ({save, onBack}) => <Page title="Achievements" onBack={onBack}><T size={18} color={C.dim}>{`${save.earned.length} of ${ACHIEVEMENTS.length} earned`}</T>{ACHIEVEMENTS.map(a => { const [have, want] = a.progress(save.career), done = save.earned.includes(a.id), prize = [...Object.values(KITS), ...Object.values(BATS)].find(i => i.need === a.id); return <Line key={a.id}><View style={s.between}><T size={22} weight={700} color={done ? C.line : C.chalk}>{a.name}</T><T size={18} color={C.dim}>{done ? 'Earned' : `${Math.min(have, want)} / ${want}`}</T></View><T size={17} color={C.dim}>{a.how + (prize ? `. Unlocks ${prize.name}.` : '')}</T>{!done && <Bar part={have / want} />}</Line>; })}</Page>;

export function Kit({save, onBack, wear}) {
  const list = (items, key, colours) => Object.entries(items).map(([id, i]) => { const locked = i.need && !save.earned.includes(i.need), on = save[key] === id; return <Press key={id} disabled={!!locked} chosen={on} label={`${i.name}${locked ? ', locked' : ''}`} onPress={() => wear({[key]: id})} style={[s.item, on && {borderColor: C.line}, locked && {opacity: .55}]}><View style={s.swatch}>{colours(i).map((c, n) => <View key={n} style={{flex: n ? 1 : 2, backgroundColor: hex(c)}} />)}</View><View style={{flex: 1}}><T size={20} weight={700}>{i.name}</T><T size={16} color={C.dim}>{locked ? ACHIEVEMENTS.find(a => a.id === i.need).how : on ? 'In use' : 'Tap to use'}</T></View></Press>; });
  return <Page title="Kit and bat" onBack={onBack}><T size={18} color={C.dim}>Looks only. Nothing here changes how the ball comes off the bat.</T><H>Kit</H>{list(KITS, 'kit', k => [k.shirt, k.legs, k.trim])}<H>Bat</H>{list(BATS, 'bat', b => [b.wood, b.label, b.grip])}</Page>;
}

export function Settings({save, set, reset, onBack, speed}) {
  const v = save.settings, steps = [[0, 'Off'], [.2, '1'], [.4, '2'], [.65, '3'], [.9, '4']], yes = [[true, 'On'], [false, 'Off']], row = (name, key, options, note) => <Line key={key}><T size={20} weight={600} style={{marginBottom: 8}}>{name}</T><Pick label={name} options={options} value={v[key]} onChange={x => set({[key]: x})} />{!!note && <T size={16} color={C.dim} style={{marginTop: 6}}>{note}</T>}</Line>;
  const ask = () => Platform.OS === 'web' ? reset(empty()) : Alert.alert('Erase all progress?', 'Your statistics, achievements and unlocked kit will be deleted from this phone. This can\'t be undone.', [{text: 'Keep it', style: 'cancel'}, {text: 'Erase', style: 'destructive', onPress: () => reset(empty())}]);
  return <Page title="Settings" onBack={onBack}>{row('Music', 'music', steps)}{row('Sound effects', 'sound', steps)}{row('Graphics', 'quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], 'Choose Low if the game feels slow. Auto drops to Low by itself on slower phones.')}{row('Difficulty', 'level', levels)}{row('Batting camera', 'camera', [['close', 'Close'], ['high', 'High']])}{row('Slow-motion replays', 'replays', yes)}{row('Camera shake', 'shake', yes)}{row('Vibration', 'haptics', yes)}{row('Time of day', 'light', [['day', 'Afternoon'], ['evening', 'Evening']])}{row('Show frame rate', 'fps', yes, speed && v.fps ? `${speed.fps.toFixed(0)} frames a second, ${speed.work.toFixed(1)} ms of work in each` : '')}
    <Press onPress={ask} style={{minHeight: 54, justifyContent: 'center', marginTop: 12}}><T size={19} weight={600} color="#ff8d73">Erase all progress</T></Press></Page>;
}

export function Card({innings: i, earned, best, onAgain, onMenu}) {
  const inset = useSafeAreaInsets(), m = i.mode === 'match', p = i.mode === 'practice', t = i.timing, shots = t.perfect + t.good + t.poor + t.missed, head = p ? 'Practice over' : m ? i.over.won ? 'You won' : i.over.won === null ? 'Match tied' : 'You lost' : best ? 'New best score' : 'Innings over';
  return <View style={[StyleSheet.absoluteFill, s.over, {paddingBottom: inset.bottom + 18}]}><Enter style={s.card}>
    <T size={22} weight={700} color={C.line}>{head}</T><View style={s.between}><T size={68} weight={800}>{m ? `${i.score}-${i.wickets}` : i.score}</T><View style={{alignItems: 'flex-end'}}><T size={19}>{`${overs(i.balls)} overs`}</T><T size={19} color={C.dim}>{m ? `Target ${i.target}` : `Strike rate ${i.balls ? (i.score / i.balls * 100).toFixed(0) : 0}`}</T></View></View>
    {!p && <T size={19} color={C.dim}>{i.over.why}</T>}
    {m && <View style={{marginTop: 12}}><View style={s.table}><T size={16} color={C.dim} style={{flex: 1}}>Batter</T>{['R', 'B', '4s', '6s'].map(h => <T key={h} size={16} color={C.dim} style={s.cell}>{h}</T>)}</View>{i.batters.map((b, n) => <View key={n} style={s.table}><View style={{flex: 1}}><T size={19} weight={600}>{b.name}</T><T size={15} color={C.dim}>{b.out || 'Not out'}</T></View>{[b.runs, b.balls, b.fours, b.sixes].map((v, k) => <T key={k} size={19} weight={k ? 500 : 700} style={s.cell}>{v}</T>)}</View>)}<View style={s.between}><T size={17} color={C.dim}>{`Bowler ${overs(i.bowler.balls)} overs, ${i.bowler.runs} runs, ${i.bowler.wickets} wkts`}</T><T size={17} color={C.dim}>{`Extras ${i.extras}`}</T></View></View>}
    {!m && <View style={[s.between, {marginTop: 10}]}>{[['Balls', i.balls], ['Fours', i.fours], ['Sixes', i.sixes], ['Run rate', rate(i.score, i.balls).toFixed(1)]].map(([a, b]) => <View key={a}><T size={26} weight={700}>{b}</T><T size={16} color={C.dim}>{a}</T></View>)}</View>}
    {!!shots && <View style={{marginTop: 14}}><View style={s.timing}>{[[t.perfect, C.line], [t.good, C.key], [t.poor, '#8a938f'], [t.missed, C.brick]].map(([n, c], k) => !!n && <View key={k} style={{flex: n, backgroundColor: c}} />)}</View><T size={16} color={C.dim} style={{marginTop: 5}}>{`${t.perfect} perfect, ${t.good} good, ${t.poor} mistimed, ${t.missed} missed`}</T></View>}
    {earned.map(a => <View key={a.id} style={s.earned}><T size={19} weight={700} color={C.ink}>{a.name}</T><T size={16} color="#3a3110">{a.how}</T></View>)}
    <View style={s.keys}><Go second title="Menu" onPress={onMenu} style={{flex: 1}} /><Go title="Bat again" onPress={onAgain} style={{flex: 1.6}} /></View></Enter></View>;
}

const s = StyleSheet.create({
  menu: {justifyContent: 'space-between', paddingHorizontal: 20}, title: {lineHeight: 60, letterSpacing: -.5, textShadowColor: '#0009', textShadowRadius: 12, textShadowOffset: {width: 0, height: 2}}, painted: {width: 92, height: 6, backgroundColor: C.line, marginTop: 6, marginBottom: 10}, shade: {textShadowColor: '#000c', textShadowRadius: 8, textShadowOffset: {width: 0, height: 1}},
  sheet: {width: '100%', maxWidth: 460}, mode: {backgroundColor: C.glass, paddingHorizontal: 18, paddingVertical: 11, minHeight: 72, justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#f5f1e633'}, first: {backgroundColor: C.line, borderTopLeftRadius: 6, borderTopRightRadius: 6, minHeight: 84}, small: {flexDirection: 'row', flexWrap: 'wrap', backgroundColor: C.glass, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#f5f1e633'}, link: {width: '50%', minHeight: 50, justifyContent: 'center', paddingHorizontal: 18},
  how: {flexDirection: 'row', paddingVertical: 5}, row: {flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#f5f1e630'}, between: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  item: {flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, borderRadius: 6, borderWidth: 2, borderColor: 'transparent', backgroundColor: C.faint, marginBottom: 8}, swatch: {width: 74, height: 46, borderRadius: 3, overflow: 'hidden', flexDirection: 'row'},
  over: {justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 16}, card: {width: '100%', maxWidth: 480, backgroundColor: '#101b1bf2', borderRadius: 8, padding: 20, borderTopWidth: 5, borderColor: C.line}, table: {flexDirection: 'row', alignItems: 'center', paddingVertical: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#f5f1e630', marginBottom: 2}, cell: {width: 36, textAlign: 'right', fontVariant: ['tabular-nums']}, timing: {flexDirection: 'row', height: 10, borderRadius: 2, overflow: 'hidden', gap: 2}, earned: {backgroundColor: C.line, borderRadius: 4, paddingHorizontal: 14, paddingVertical: 9, marginTop: 12}, keys: {flexDirection: 'row', gap: 10, marginTop: 18},
});
