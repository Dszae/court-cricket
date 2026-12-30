// The scorecard of a match, used at the break, in the pause menu and at the end.
import {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {C, Pick, T} from './parts';
import {extras, overs, rate, strike} from '../rules';

const Row = ({cells, head, name, note, strong}) => <View style={s.row}><View style={{flex: 1}}><T size={head ? 15 : 18} weight={head ? 500 : strong ? 700 : 600} color={head ? C.dim : C.chalk} numberOfLines={1}>{name}</T>{!!note && <T size={14} color={C.dim} numberOfLines={1}>{note}</T>}</View>{cells.map((v, i) => <T key={i} size={head ? 15 : 18} weight={!head && !i ? 700 : 500} color={head ? C.dim : C.chalk} style={[s.cell, i === cells.length - 1 && {width: 44}]}>{v}</T>)}</View>;
export function Innings({innings: i}) {
  return <View><View style={s.head}><T size={22} weight={700}>{i.side}</T><T size={26} weight={800}>{`${i.score}-${i.wickets}`}<T size={17} color={C.dim}>{`  ${overs(i.balls)} ov`}</T></T></View>
    <Row head name="Batting" cells={['R', 'B', '4', '6', 'SR']} />{i.batters.map((b, n) => <Row key={n} name={b.name} note={b.out || (n === i.striker || n === i.other ? 'not out' : '')} strong={!b.out} cells={[b.runs, b.balls, b.fours, b.sixes, strike(b).toFixed(0)]} />)}
    <T size={15} color={C.dim} style={{marginVertical: 5}}>{`Extras ${extras(i)} (wd ${i.extras.wide}, nb ${i.extras.noBall}, b ${i.extras.bye}, lb ${i.extras.legBye})   Run rate ${rate(i.score, i.balls).toFixed(1)}`}</T>
    <Row head name="Bowling" cells={['O', 'M', 'R', 'W', 'Econ']} />{i.bowlers.filter(b => b.balls || b.runs).map((b, n) => <Row key={n} name={b.name} cells={[overs(b.balls), b.maidens, b.runs, b.wickets, rate(b.runs, b.balls).toFixed(1)]} />)}
    {!!i.fall.length && <T size={15} color={C.dim} style={{marginTop: 5}}>{`Wickets fell at ${i.fall.map(f => `${f.score} (${f.name})`).join(', ')}`}</T>}</View>;
}
// All innings of a match, one at a time.
export function Scorecard({game}) {
  const [n, setN] = useState(game.innings.length - 1), at = Math.min(n, game.innings.length - 1), name = (s, i) => i > 1 ? `Super Over ${s.side}` : s.side;
  return <View style={{gap: 8}}>{game.innings.length > 1 && <Pick label="Innings" wrap={game.innings.length > 2} options={game.innings.map((s, i) => [i, name(s, i)])} value={at} onChange={setN} />}<Innings innings={game.innings[at]} /></View>;
}
const s = StyleSheet.create({head: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginVertical: 4}, row: {flexDirection: 'row', alignItems: 'center', paddingVertical: 3, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#f5f1e626'}, cell: {width: 34, textAlign: 'right', fontVariant: ['tabular-nums']}});
