import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useId, useState, type ReactNode } from 'react';
import Svg, { Defs, LinearGradient as SvgLinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Animated, Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, isDay, radius, shade, tintToward } from '../theme.ts';
import { Icon, type IconName } from './Icon.tsx';
import { Motif, type MotifKind } from './Motif.tsx';
import { PressableScale } from './ui.tsx';

// Liquid Glass, as iOS 27 has it: a blur of what's behind, a thin fill, and a defined edge (a lighter line on top, a
// hairline all round) rather than a drop shadow. Dark glass is a light grey, not black, so it lifts off the page.

/** The fills and edges: `chrome` for bars over the page, `onColor` for pills and buttons on a team-colour flood. */
export const glassTone = {
  chrome: {
    fill: isDay ? 'rgba(255,255,255,0.72)' : 'rgba(58,58,62,0.62)',
    edge: isDay ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.14)',
    shine: isDay ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.22)',
    blur: isDay ? ('systemChromeMaterialLight' as const) : ('systemChromeMaterialDark' as const),
  },
  onColor: {
    fill: 'rgba(255,255,255,0.16)',
    edge: 'rgba(255,255,255,0.28)',
    shine: 'rgba(255,255,255,0.5)',
    blur: 'light' as const,
  },
};

const web = Platform.OS === 'web';

/** A pane of glass. Children sit on it; `round` makes it a pill or circle by its own height. */
export function Glass({
  children,
  style,
  tone = 'chrome',
  intensity = 40,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: keyof typeof glassTone;
  intensity?: number;
}) {
  const g = glassTone[tone];
  const flat = StyleSheet.flatten(style) ?? {};
  const r = (flat.borderRadius as number | undefined) ?? radius.xl;
  return (
    <View
      style={[
        styles.pane,
        { borderRadius: r, borderColor: g.edge },
        web
          ? ({
              backgroundColor: g.fill,
              backdropFilter: `blur(${Math.round(intensity / 2)}px) saturate(180%)`,
              WebkitBackdropFilter: `blur(${Math.round(intensity / 2)}px) saturate(180%)`,
              boxShadow: `inset 0 1px 0 ${g.shine}`,
            } as object)
          : { backgroundColor: 'transparent' },
        style,
      ]}
    >
      {!web && (
        <>
          <BlurView pointerEvents="none" intensity={intensity} tint={g.blur} style={[StyleSheet.absoluteFill, { borderRadius: r, overflow: 'hidden' }]} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, backgroundColor: g.fill }]} />
          <View pointerEvents="none" style={[styles.shine, { borderTopLeftRadius: r, borderTopRightRadius: r, borderColor: g.shine }]} />
        </>
      )}
      {children}
    </View>
  );
}

/** The round glass button that sits on a flood: back, settings, more. 44pt, a white glyph. */
export function GlassButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <PressableScale accessibilityLabel={label} scaleTo={0.88} hitSlop={6} onPress={onPress}>
      <Glass tone="onColor" style={styles.round}>
        <Icon name={icon} size={20} color="#FFFFFF" />
      </Glass>
    </PressableScale>
  );
}

/**
 * The bar that settles over the top of a page once it scrolls, iOS 27's hard edge: glass, a hairline under it, and
 * the page's name small in the middle. It fades in as the big title goes under it.
 */
export function ScrollEdgeBar({ y, title, from = 80, left, right }: { y: Animated.Value; title: string; from?: number; left?: ReactNode; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const opacity = y.interpolate({ inputRange: [from, from + 40], outputRange: [0, 1], extrapolate: 'clamp' });
  // While it is see-through it must not take taps meant for the buttons under it (the back button, the flood's pills).
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = y.addListener(({ value }) => setShown(value > from + 20));
    return () => y.removeListener(id);
  }, [y, from]);
  return (
    <Animated.View pointerEvents={shown ? 'box-none' : 'none'} style={[styles.bar, { paddingTop: insets.top, opacity }]}>
      <Glass style={[StyleSheet.absoluteFill, { borderRadius: 0, borderWidth: 0, borderBottomWidth: StyleSheet.hairlineWidth }]} intensity={60} />
      <View style={styles.barRow}>
        <View style={styles.barSide}>{left}</View>
        <Text style={styles.barTitle} numberOfLines={1}>
          {title}
        </Text>
        <View style={[styles.barSide, { alignItems: 'flex-end' }]}>{right}</View>
      </View>
    </Animated.View>
  );
}

/**
 * A team-colour flood: the top of a page washed in the two sides' colours, running under the status bar and fading
 * into the page, so the match is the whole screen and not a box on it. Drawn as a soft mesh: the two colours blended on
 * the diagonal (both are taken deep enough for white type, and only near hues share a flood, so the blend stays clean),
 * a lit glow of the first colour from the top corner, depth in the second from the far side, and a sheen at the top.
 */
export function Flood({ tint, height = 560, motif = 'jaali' }: { tint: [string, string]; height?: number; motif?: MotifKind }) {
  const id = `f${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [a, b] = tint;
  return (
    <View pointerEvents="none" style={[styles.flood, { height }]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Defs>
          <SvgLinearGradient id={`${id}l`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={a} />
            <Stop offset="1" stopColor={b} />
          </SvgLinearGradient>
          <RadialGradient id={`${id}a`} cx="6" cy="0" r="70" fx="6" fy="0" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={tintToward(a, 0.28)} stopOpacity="0.85" />
            <Stop offset="1" stopColor={a} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${id}b`} cx="100" cy="70" r="75" fx="100" fy="70" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={shade(b, 0.4)} stopOpacity="0.8" />
            <Stop offset="1" stopColor={b} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${id}c`} cx="60" cy="0" r="40" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.14" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}l)`} />
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}a)`} />
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}b)`} />
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}c)`} />
      </Svg>
      {/* The place's own Indian pattern, felt more than seen, fading out with the colour. */}
      <Motif kind={motif} opacity={0.06} />
      {/* A touch deeper under the status bar, so its glyphs read. */}
      <LinearGradient colors={['rgba(0,0,0,0.14)', 'rgba(0,0,0,0)']} locations={[0, 0.22]} style={StyleSheet.absoluteFill} />
      {/* Into the page. In light, a deep colour faded straight into pale grey goes through mud, so it passes through a
          pastel of its own hue on the way. */}
      <LinearGradient
        colors={isDay ? [tintToward(b, 0.55, colors.bg) + '00', tintToward(b, 0.84, colors.bg), colors.bg] : [`${colors.bg}00`, colors.bg]}
        locations={isDay ? [0, 0.6, 1] : [0, 1]}
        style={[styles.floodFoot]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pane: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  shine: { position: 'absolute', left: 0, right: 0, top: 0, height: 12, borderTopWidth: 1 },
  bar: { position: 'absolute', left: 0, right: 0, top: 0, zIndex: 50 },
  barRow: { height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  barSide: { width: 72 },
  barTitle: { flex: 1, textAlign: 'center', color: colors.text, fontSize: 17, ...font.semibold },
  flood: { position: 'absolute', left: 0, right: 0, top: 0 },
  floodFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '38%' },
});
