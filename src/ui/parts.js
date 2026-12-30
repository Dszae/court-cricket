// Colours, type and controls. The colours are the court's own: brick edge, key paint, the yellow line, chalk.
import {useEffect, useState} from 'react';
import {Animated, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {play} from '../sound';

export const C = {ink: '#101b1b', deep: '#182828', key: '#2c6b68', line: '#f2c230', brick: '#c24a2c', chalk: '#f5f1e6', dim: '#b4c0bb', faint: '#f5f1e61f', glass: '#101b1be6'};
const FACE = {500: 'BarlowCondensed_500Medium', 600: 'BarlowCondensed_600SemiBold', 700: 'BarlowCondensed_700Bold', 800: 'BarlowCondensed_800ExtraBold'};
export const T = ({size = 18, weight = 500, color = C.chalk, style, ...rest}) => <Text maxFontSizeMultiplier={1.25} {...rest} style={[{fontFamily: FACE[weight], fontSize: size, lineHeight: Math.round(size * 1.18), color}, style]} />;
export const Press = ({onPress, style, label, chosen, children, quiet, disabled}) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected: chosen, disabled}} disabled={disabled} hitSlop={4} onPress={() => { if (!quiet) play('tap'); onPress(); }} style={({pressed}) => [style, pressed && {opacity: .65}]}>{children}</Pressable>;
export const Go = ({title, onPress, second, style}) => <Press onPress={onPress} style={[p.go, second && p.second, style]}><T size={22} weight={700} color={second ? C.chalk : C.ink}>{title}</T></Press>;
export const Pick = ({options, value, onChange, label, wrap}) => <View style={[p.pick, wrap && {flexWrap: 'wrap'}]} accessibilityRole="radiogroup" accessibilityLabel={label}>{options.map(([v, name]) => <Press key={String(v)} chosen={v === value} onPress={() => onChange(v)} style={[p.option, wrap && {flexBasis: '33%'}, v === value && p.chosen]}><T size={17} weight={600} color={v === value ? C.ink : C.chalk} numberOfLines={1}>{name}</T></Press>)}</View>;
export const H = ({children}) => <T size={22} weight={700} color={C.line} style={{marginTop: 24, marginBottom: 8}}>{children}</T>;
export const Line = ({children, style}) => <View style={[p.line, style]}>{children}</View>;
export const Fact = ({name, value}) => <View style={p.fact}><T size={18} color={C.dim}>{name}</T><T size={22} weight={700} style={p.number}>{value}</T></View>;
export const Bar = ({part, color = C.line}) => <View style={p.bar}><View style={{height: 4, width: `${Math.round(Math.min(1, part) * 100)}%`, backgroundColor: color}} /></View>;
// Slides in once when it appears.
export function Enter({children, style, from = 18, delay = 0}) {
  const [v] = useState(() => new Animated.Value(0)); useEffect(() => { const a = Animated.timing(v, {toValue: 1, duration: 240, delay, useNativeDriver: true}); a.start(); return () => a.stop(); }, [v, delay]);
  return <Animated.View style={[style, {opacity: v, transform: [{translateY: v.interpolate({inputRange: [0, 1], outputRange: [from, 0]})}]}]}>{children}</Animated.View>;
}
export function Page({title, onBack, children}) {
  const inset = useSafeAreaInsets();
  return <View style={[StyleSheet.absoluteFill, {backgroundColor: '#101b1bf5', paddingTop: inset.top + 8}]}>
    <View style={p.head}><Press onPress={onBack} label="Back" style={p.backKey}><T size={20} weight={600} color={C.line}>Back</T></Press><T size={30} weight={800} accessibilityRole="header">{title}</T></View>
    <ScrollView contentContainerStyle={{paddingHorizontal: 20, paddingBottom: inset.bottom + 28, width: '100%', maxWidth: 620, alignSelf: 'center'}} showsVerticalScrollIndicator={false}><Enter>{children}</Enter></ScrollView></View>;
}
export const p = StyleSheet.create({
  go: {minHeight: 54, paddingHorizontal: 26, backgroundColor: C.line, borderRadius: 4, alignItems: 'center', justifyContent: 'center'}, second: {backgroundColor: '#f5f1e624'},
  pick: {flexDirection: 'row', borderRadius: 4, overflow: 'hidden', backgroundColor: C.faint}, option: {flex: 1, minHeight: 46, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center'}, chosen: {backgroundColor: C.line},
  line: {borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#f5f1e640', paddingVertical: 13}, fact: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#f5f1e630'}, number: {fontVariant: ['tabular-nums']},
  bar: {height: 4, backgroundColor: C.faint, borderRadius: 2, overflow: 'hidden', marginTop: 6}, head: {flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingBottom: 10}, backKey: {minHeight: 46, justifyContent: 'center', paddingRight: 8},
});
