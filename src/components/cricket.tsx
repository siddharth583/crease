import { LinearGradient as Fade } from 'expo-linear-gradient';
import { AXIS_FONT } from './ScoreCharts.tsx';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { colors, ink } from '../theme.ts';
import { css, EASE_OUT, useReducedMotion } from './motion.tsx';

// Cricket furniture: the shapes that make a screen feel like it belongs to a cricket ground and not to a generic
// dashboard. Use these (with the motion helpers) instead of plain lines and boxes wherever they fit.

const native = Platform.OS !== 'web';

/**
 * A quiet divider between the parts of a card: one hairline that fades out at both ends. (It keeps its old name and
 * height so every card spaces the same.) `stitch` is no longer used.
 */
export function SeamDivider({ color, style }: { color?: string; style?: StyleProp<ViewStyle>; stitch?: number }) {
  const c = color ?? ink(0.14);
  return (
    <View style={[{ height: 9, justifyContent: 'center' }, style]} accessible={false}>
      <Fade colors={['transparent', c, c, 'transparent']} locations={[0, 0.15, 0.85, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 1 }} />
    </View>
  );
}

const SPIN = css({ '0%': { transform: 'rotate(0deg)' }, '100%': { transform: 'rotate(360deg)' } }, 1400, 'linear');

/** A cricket ball with its seam: for icons, bullets and loaders. `spin` rolls it. */
export function SeamBall({ size = 28, color = colors.danger, seam = '#FFF1E2', spin = false }: { size?: number; color?: string; seam?: string; spin?: boolean }) {
  const still = useReducedMotion();
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!spin || still || !native) return;
    const loop = Animated.loop(Animated.timing(turn, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [spin, still, turn]);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View style={[{ width: size, height: size }, native ? { transform: [{ rotate }] } : spin && !still ? SPIN : null]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Circle cx="50" cy="50" r="48" fill={color} />
        <Path d="M30 8 C 52 30, 52 70, 30 92" fill="none" stroke={seam} strokeWidth="3.2" opacity={0.9} />
        <Path d="M70 8 C 48 30, 48 70, 70 92" fill="none" stroke={seam} strokeWidth="3.2" opacity={0.9} />
        <G stroke={seam} strokeWidth="2.6" strokeLinecap="round" opacity={0.85}>
          {[22, 34, 46, 58, 70].map((y) => (
            <G key={y}>
              <Line x1={y < 40 ? 36 + (y - 22) * 0.1 : 40} y1={y} x2={y < 40 ? 44 : 46} y2={y + 4} />
              <Line x1={y < 40 ? 64 - (y - 22) * 0.1 : 60} y1={y} x2={y < 40 ? 56 : 54} y2={y + 4} />
            </G>
          ))}
        </G>
      </Svg>
    </Animated.View>
  );
}

/**
 * Three stumps and two bails. When `hit` turns true the bails fly off and the stumps knock back: the wicket falling.
 * It resets when `hit` goes false again.
 */
export function Stumps({ size = 64, hit = false, color = colors.text, bail = colors.accent }: { size?: number; hit?: boolean; color?: string; bail?: string }) {
  const still = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return v.setValue(hit ? 1 : 0);
    Animated.spring(v, { toValue: hit ? 1 : 0, useNativeDriver: native, speed: 9, bounciness: 12 }).start();
  }, [hit, still, v]);
  const w = size * 0.13;
  const h = size * 0.78;
  const lean = (d: number) => v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${d}deg`] });
  const stump = (i: number, d: number) => (
    <Animated.View key={i} style={{ width: w, height: h, borderRadius: w / 2, backgroundColor: color, marginHorizontal: w * 0.35, transform: [{ rotate: lean(d) }], transformOrigin: 'bottom' as never }} />
  );
  const fly = (dx: number, dy: number, rot: number) => ({
    transform: [
      { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
      { translateY: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, dy, 0] }) },
      { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${rot}deg`] }) },
    ],
  });
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end' }}>
      <View style={{ position: 'absolute', top: size * 0.06, flexDirection: 'row' }}>
        <Animated.View style={[{ width: w * 2.3, height: w * 0.45, borderRadius: w, backgroundColor: bail, marginRight: w * 0.6 }, fly(-size * 0.4, -size * 0.45, -70)]} />
        <Animated.View style={[{ width: w * 2.3, height: w * 0.45, borderRadius: w, backgroundColor: bail }, fly(size * 0.45, -size * 0.55, 80)]} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        {stump(0, -14)}
        {stump(1, 6)}
        {stump(2, 18)}
      </View>
    </View>
  );
}

/**
 * A number that rolls like a scoreboard digit: the old value slides up out of the window as the new one arrives from
 * below. Each character rolls on its own, so 99 to 100 turns three digits.
 */
export function Flip({ value, style, lineHeight }: { value: string | number; style?: StyleProp<TextStyle>; lineHeight: number }) {
  const text = String(value);
  return (
    <View style={{ flexDirection: 'row', height: lineHeight, overflow: 'hidden' }} accessibilityLabel={text}>
      {[...text].map((ch, i) => (
        <Digit key={`${text.length - i}`} ch={ch} style={style} lineHeight={lineHeight} />
      ))}
    </View>
  );
}

function Digit({ ch, style, lineHeight }: { ch: string; style?: StyleProp<TextStyle>; lineHeight: number }) {
  const still = useReducedMotion();
  const [prev, setPrev] = useState(ch);
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (ch === prev) return;
    if (still) return setPrev(ch);
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 420, easing: EASE_OUT, useNativeDriver: native }).start(() => setPrev(ch));
  }, [ch, prev, still, v]);
  const rolling = ch !== prev;
  const out = v.interpolate({ inputRange: [0, 1], outputRange: [0, -lineHeight] });
  const inn = v.interpolate({ inputRange: [0, 1], outputRange: [lineHeight, 0] });
  return (
    <View style={{ height: lineHeight }}>
      {rolling ? (
        <>
          <Animated.Text style={[style, { lineHeight, position: 'absolute', transform: [{ translateY: out }] }]}>{prev}</Animated.Text>
          <Animated.Text style={[style, { lineHeight, transform: [{ translateY: inn }] }]}>{ch}</Animated.Text>
        </>
      ) : (
        <Text style={[style, { lineHeight }]}>{ch}</Text>
      )}
    </View>
  );
}

/**
 * A player's shirt, for when there is no photo: a cricket jersey in their side's colours with their initials on the
 * chest, standing where the cut-out would. `id` keeps gradients apart when several share a page.
 */
export function Jersey({ size, from, to, initials, id }: { size: number; from: string; to: string; initials: string; id: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id={`${id}j`} x1="0" y1="0" x2="0.3" y2="1">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Path d="M31 10 L43 5 Q50 12 57 5 L69 10 L91 27 L80 43 L71 36 L71 95 L29 95 L29 36 L20 43 L9 27 Z" fill={`url(#${id}j)`} stroke="rgba(255,255,255,0.25)" strokeWidth="1.2" strokeLinejoin="round" />
      <Path d="M43 5 Q50 16 57 5" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="2.4" />
      <Path d="M29 36 L29 95 M71 36 L71 95" stroke="rgba(0,0,0,0.18)" strokeWidth="5" />
      <SvgText x="50" y="64" fontSize="24" fontWeight="900" fontFamily={AXIS_FONT} fill="rgba(255,255,255,0.92)" textAnchor="middle" letterSpacing="-1">
        {initials}
      </SvgText>
    </Svg>
  );
}
