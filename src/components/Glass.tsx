import { TeamCrest } from './TeamCrest.tsx';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useEffect, useId, useState, type ReactNode } from 'react';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Mask, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Animated, Platform, StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, isDay, kitOf, radius, shade, space, tintToward } from '../theme.ts';
import { KitWall } from './Kit.tsx';
import { Icon, type IconName } from './Icon.tsx';
import { Motif, type MotifKind } from './Motif.tsx';
import { PressableScale, usePaperSetter } from './ui.tsx';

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

/** The colours of the flood the content above sits on, set by `FloodZone`. */
const FloodTintContext = createContext<[string, string] | null>(null);
/** Sets (or, with null, clears) the flood colour glass takes: a card with its own colour clears it for its contents. */
export const FloodTintProvider = FloodTintContext.Provider;
/** The flood's colours, inside a `FloodZone`; null elsewhere. */
export const useFloodTint = () => useContext(FloodTintContext);

/**
 * What sits on a page's flood: the hero, measured (pass `onLayout` from `useFloodEdge`) so the flood fades out just
 * under it. Glass inside takes the flood's own colour as its fill rather than a thin white, so white type on it keeps
 * its contrast even where the fade has begun to lighten what's behind.
 */
export function FloodZone({ tint, onLayout, style, children }: { tint: [string, string]; onLayout?: (e: LayoutChangeEvent) => void; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  return (
    <FloodTintContext.Provider value={tint}>
      <View onLayout={onLayout} style={style}>
        {children}
      </View>
    </FloodTintContext.Provider>
  );
}

/**
 * The card that ends a hero: the page's own white, lifted with a soft shadow, holding the hero's stat triplet in dark
 * type. It sits across the line where the flood fades into the page, so it reads the same whatever the colour behind
 * does, and gives the hero a clean, deliberate foot (as Wallet and Monzo end their headers).
 */
export function HeroCard({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.heroCard, style]}>{children}</View>;
}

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
  const flood = useFloodTint();
  const base = glassTone[tone];
  // On a flood, glass is the flood's colour itself (nearly opaque, a touch lighter), so it reads the same wherever it
  // sits, deep in the colour or where the fade has begun.
  const g = tone === 'onColor' && flood ? { ...base, fill: `${tintToward(flood[0], 0.08)}E6` } : base;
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
/** A side's colour lightened toward the page but kept saturated: the wash the flood passes through on its way out. */
const wash = (c: string) => (isDay ? tintToward(c, 0.62, colors.bg) : tintToward(c, 0.55, colors.bg));

/** How far the flood takes to fade into the page. Long and eased, so it reads as a blend rather than an edge. */
export const FLOOD_FADE = 140;
/** The page's usual gap under a hero. The fade ends exactly there, so the spacing stays as it was. */
export const AFTER_FLOOD = 24;
/** So the fade starts well up behind the hero and is seen on every page alike, whether the hero ends in see-through
 *  glass or a solid button: it lightens around that last element and finishes in the gap. */
const FADE_OVERLAP = FLOOD_FADE - AFTER_FLOOD;

/**
 * Where a page's flood should end, measured rather than guessed: put `onLayout` on the last thing that sits on the
 * colour (a direct child of the scroll content, where the flood lives too) and pass `height` and `fade` to `Flood`. The
 * colour then runs solid to that element's foot and fades into the page over `FLOOD_FADE` just below it, so nothing
 * on the page itself ever sits in the fade. Until it's measured, `fallback` stands in.
 */
export function useFloodEdge(fallback: number) {
  const [end, setEnd] = useState<number | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    const v = Math.round(y + height);
    setEnd((prev) => (prev === v ? prev : v));
  };
  return { height: end === null ? fallback : end + FLOOD_FADE - FADE_OVERLAP, fade: end === null ? undefined : FLOOD_FADE, onLayout };
}

/**
 * `crest`: a side's name, for its own badge as the pattern (the team page) in place of the cricket drawing. `team`: a
 * side whose pages these are (a player's); a side with a kit wears its wallpaper in place of either.
 */
export function Flood({ tint, height = 560, fade, motif = 'seam', crest, team }: { tint: [string, string]; height?: number; fade?: number; motif?: MotifKind; crest?: string; team?: string | null }) {
  const kit = kitOf(team ?? crest);
  // The page's paper: this pattern, faint under the whole page in the flood's hue (lifted after dark, so it shows on
  // black). A side's crest or kit pages have their own.
  const setPaper = usePaperSetter();
  const paperColor = isDay ? tint[0] : tintToward(tint[0], 0.35);
  useEffect(() => {
    if (!setPaper || kit || crest) return;
    setPaper({ kind: motif, color: paperColor });
    return () => setPaper(null);
  }, [setPaper, kit, crest, motif, paperColor]);
  const id = `f${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [a, b] = tint;
  // Where the fade starts, in the 0–100 box: a fixed distance from the foot when measured, else the lower half.
  const wy = fade ? Math.max(0, 100 - (fade / height) * 100) : 48;
  const py = wy + (100 - wy) * 0.2;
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
          {/* Depth, kept high on the right so it never reaches the fade below and darkens it. */}
          <RadialGradient id={`${id}b`} cx="100" cy="38" r="62" fx="100" fy="38" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={shade(b, 0.35)} stopOpacity="0.7" />
            <Stop offset="1" stopColor={b} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${id}c`} cx="60" cy="0" r="40" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.14" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
          {/* The fade into the page. A deep colour laid straight over the page colour turns muddy halfway, so first it
              passes through a light, still saturated wash of both sides' colours (one on each side, as in the
              gradient above), and only then into the page. */}
          <SvgLinearGradient id={`${id}w`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={wash(a)} />
            <Stop offset="1" stopColor={wash(b)} />
          </SvgLinearGradient>
          <SvgLinearGradient id={`${id}wm`} x1="0" y1="0" x2="0" y2="1">
            {/* Eased in: the colour holds through the upper half, where white type may still sit, then gives way. */}
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
            <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity="0.04" />
            <Stop offset="0.7" stopColor="#FFFFFF" stopOpacity="0.4" />
            <Stop offset="0.88" stopColor="#FFFFFF" stopOpacity="0.85" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="1" />
          </SvgLinearGradient>
          <Mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y={wy} width="100" height={100 - wy}>
            <Rect x="0" y={wy} width="100" height={100 - wy} fill={`url(#${id}wm)`} />
          </Mask>
          <SvgLinearGradient id={`${id}p`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.bg} stopOpacity="0" />
            <Stop offset="0.5" stopColor={colors.bg} stopOpacity="0.04" />
            <Stop offset="0.76" stopColor={colors.bg} stopOpacity="0.4" />
            <Stop offset="0.92" stopColor={colors.bg} stopOpacity="0.88" />
            <Stop offset="1" stopColor={colors.bg} stopOpacity="1" />
          </SvgLinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}l)`} />
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}a)`} />
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}b)`} />
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}c)`} />
        <Rect x="0" y={wy} width="100" height={100 - wy} fill={`url(#${id}w)`} mask={`url(#${id}m)`} />
        <Rect x="0" y={py} width="100" height={100 - py} fill={`url(#${id}p)`} />
      </Svg>
      {/* The place's own cricket pattern, felt more than seen, fading out with the colour. */}
      {kit ? (
        // A side with a kit: its wallpaper, at full strength behind the hero, gone before the wash.
        <KitWall kit={kit} hold={(wy / 100) * 0.7} gone={(wy + (100 - wy) * 0.35) / 100} />
      ) : crest ? (
        // The side's own badge, huge and cropped off the top right, blended into the colour so it reads as a watermark.
        <View style={styles.crestMark}>
          <TeamCrest name={crest} size={460} />
        </View>
      ) : (
        <Motif kind={motif} opacity={0.06} />
      )}
      {/* A touch deeper under the status bar, so its glyphs read. */}
      <LinearGradient colors={['rgba(0,0,0,0.14)', 'rgba(0,0,0,0)']} locations={[0, 0.22]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

const styles = StyleSheet.create({
  crestMark: { position: 'absolute', top: 10, right: -150, opacity: 0.13, transform: [{ rotate: '-12deg' }], mixBlendMode: 'luminosity' },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pane: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  shine: { position: 'absolute', left: 0, right: 0, top: 0, height: 12, borderTopWidth: 1 },
  bar: { position: 'absolute', left: 0, right: 0, top: 0, zIndex: 50 },
  barRow: { height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  barSide: { width: 72 },
  barTitle: { flex: 1, textAlign: 'center', color: colors.text, fontSize: 17, ...font.semibold },
  flood: { position: 'absolute', left: 0, right: 0, top: 0 },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: space.lg,
    ...(Platform.OS === 'web'
      ? ({ boxShadow: isDay ? '0 10px 30px rgba(0,0,0,0.14), 0 1px 3px rgba(0,0,0,0.06)' : '0 10px 30px rgba(0,0,0,0.5)' } as object)
      : { shadowColor: '#000', shadowOpacity: isDay ? 0.14 : 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 6 }),
  },
});
