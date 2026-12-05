import { Icon, type IconName } from './Icon.tsx';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, pairTint, radius, space } from '../theme.ts';
import { Flood, Glass, GlassButton } from './Glass.tsx';
import { TeamCrest } from './TeamCrest.tsx';
import { useLayout } from './layout.tsx';
import { Confetti, useReducedMotion } from './motion.tsx';
import { PressableScale, tap } from './ui.tsx';

// The toss. Most of the time it was done with a real coin out on the field, so the quickest way is to tap the side
// that won. Without a coin, one is tossed here: someone calls, it spins up and comes down, and the winner chooses.
// The whole screen is the two sides' flood: the sides face to face at the top, the coin centre stage, the choices
// under the thumb.

const native = Platform.OS !== 'web';
type Face = 'heads' | 'tails';
type Side = 0 | 1;
type Phase = 'start' | 'call' | 'flight' | 'choose';
export type TossResult = { winner: '0' | '1'; choice: 'bat' | 'bowl' };

const COIN = 140;
const FLIGHT_MS = 1700;
/** The most the coin goes up, in points; less when the stage is short. */
const RISE = 230;
const WHITE = '#FFFFFF';
const BLACK = '#000000';

const FACE_ICON: Record<Face, 'crown' | 'cricket'> = { heads: 'crown', tails: 'cricket' };
const FACE_LABEL: Record<Face, string> = { heads: 'Heads', tails: 'Tails' };

/** One side of the coin: gold, a ring inside the rim, a crown on heads and a bat on tails. */
function CoinFace({ face }: { face: Face }) {
  return (
    <LinearGradient
      colors={['#FFF0B0', '#F2C14E', '#B9851A', '#F7D477']}
      locations={[0, 0.35, 0.7, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.coinFace}
    >
      <View style={styles.coinRing} />
      <Icon name={FACE_ICON[face]} size={60} color="#6B4708" />
    </LinearGradient>
  );
}

/**
 * The coin's flight as interpolations of one clock: up and down on an arc, a little bigger at the top, and spinning
 * end over end (squashed flat and back), heads or tails showing by which way up it is. It always starts heads up; it
 * turns a whole number of times to land heads, and half a turn more to land tails.
 */
function flight(t: Animated.Value, turns: number, rise: number) {
  const steps = 48;
  const at = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  const angle = (x: number) => 2 * Math.PI * turns * x;
  const translateY = t.interpolate({ inputRange: at, outputRange: at.map((x) => -rise * 4 * x * (1 - x)) });
  const scale = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.18, 1] });
  const scaleY = t.interpolate({ inputRange: at, outputRange: at.map((x) => Math.max(0.06, Math.abs(Math.cos(angle(x))))) });
  // Heads shows while the coin faces us: it flips over each time it passes edge-on.
  const flips = Math.round(turns * 2);
  const inputRange = [0];
  const outputRange = [1];
  for (let k = 0; k < flips; k++) {
    const edge = (k + 0.5) / (2 * turns);
    inputRange.push(edge - 0.0005, edge);
    outputRange.push(k % 2 === 0 ? 1 : 0, k % 2 === 0 ? 0 : 1);
  }
  inputRange.push(1);
  outputRange.push(flips % 2 === 0 ? 1 : 0);
  const heads = t.interpolate({ inputRange, outputRange });
  const shadow = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.35, 1] });
  return { translateY, scale, scaleY, heads, tails: Animated.subtract(1, heads), shadow };
}

/** A side as a big glass card on the flood: its crest in a glass disc, its name. Marked when it calls or wins. */
function SideCard({
  name,
  mark,
  dim,
  onPress,
  label,
  selected,
}: {
  name: string;
  mark?: { icon: IconName; text: string } | null;
  dim?: boolean;
  onPress?: () => void;
  label: string;
  selected?: boolean;
}) {
  return (
    <PressableScale
      scaleTo={0.95}
      wrapStyle={{ flex: 1 }}
      disabled={!onPress}
      dimWhenDisabled={false}
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
    >
      <View style={{ opacity: dim ? 0.45 : 1 }}>
        <Glass tone="onColor" style={[styles.card, mark && styles.cardOn]}>
          <Glass tone="onColor" style={styles.disc}>
            <TeamCrest name={name} size={62} />
          </Glass>
          <Text style={styles.cardName} numberOfLines={2}>
            {name}
          </Text>
        </Glass>
      </View>
      {mark && (
        <View style={styles.mark} pointerEvents="none">
          <Icon name={mark.icon} size={13} color={BLACK} />
          <Text style={styles.markText}>{mark.text}</Text>
        </View>
      )}
    </PressableScale>
  );
}

/** The white pill under the thumb, and its quieter glass sibling. */
function Pill({ icon, label, onPress, a11y, tall, glass }: { icon?: IconName; label: string; onPress: () => void; a11y?: string; tall?: boolean; glass?: boolean }) {
  const content = (
    <>
      {icon && <Icon name={icon} size={tall ? 22 : 19} color={glass ? WHITE : BLACK} />}
      <Text style={[styles.pillText, tall && styles.pillTextTall, glass && { color: WHITE }]}>{label}</Text>
    </>
  );
  return (
    <PressableScale scaleTo={0.96} wrapStyle={glass ? undefined : { flex: 1 }} hitSlop={glass ? 6 : undefined} onPress={onPress} accessibilityLabel={a11y ?? label}>
      {glass ? (
        <Glass tone="onColor" style={[styles.pill, styles.pillGlass]}>
          {content}
        </Glass>
      ) : (
        <View style={[styles.pill, styles.pillWhite, tall && styles.pillTall]}>{content}</View>
      )}
    </PressableScale>
  );
}

export function TossScene({
  visible,
  names,
  onClose,
  onDone,
}: {
  visible: boolean;
  names: [string, string];
  onClose: () => void;
  onDone: (result: TossResult) => void;
}) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  // On a tablet or laptop everything keeps to a column in the middle, not cards the width of the screen.
  const { wide, gutter, height } = useLayout();
  const [phase, setPhase] = useState<Phase>('start');
  const [caller, setCaller] = useState<Side>(1);
  const [face, setFace] = useState<Face | null>(null);
  const [winner, setWinner] = useState<Side>(0);
  const [turns, setTurns] = useState(6);
  const [stage, setStage] = useState(300);
  const callRef = useRef<Face>('heads');
  const t = useRef(new Animated.Value(0)).current;
  const land = useRef(new Animated.Value(1)).current;
  const result = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    setPhase('start');
    setFace(null);
    setTurns(6);
    t.setValue(0);
    result.setValue(0);
  }, [visible, t, result]);

  const showResult = () => {
    result.setValue(0);
    Animated.timing(result, { toValue: 1, duration: still ? 0 : 320, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  };

  const toss = (call: Face) => {
    callRef.current = call;
    const landed: Face = Math.random() < 0.5 ? 'heads' : 'tails';
    const won = (landed === call ? caller : 1 - caller) as Side;
    setTurns(5 + Math.floor(Math.random() * 3) + (landed === 'tails' ? 0.5 : 0));
    setWinner(won);
    setFace(null);
    setPhase('flight');
    tap('medium');
    const done = () => {
      setFace(landed);
      setPhase('choose');
      tap('success');
      showResult();
      land.setValue(0.9);
      Animated.spring(land, { toValue: 1, useNativeDriver: native, speed: 20, bounciness: 14 }).start();
    };
    t.setValue(0);
    if (still) {
      t.setValue(1);
      done();
      return;
    }
    Animated.timing(t, { toValue: 1, duration: FLIGHT_MS, easing: Easing.linear, useNativeDriver: native }).start(({ finished }) => finished && done());
  };

  const wonOnField = (side: Side) => {
    setWinner(side);
    setFace(null);
    setTurns(6);
    t.setValue(0);
    setPhase('choose');
    showResult();
  };

  // The coin goes up out of its stage, over the sides' cards, but never off the top of the screen.
  const rise = Math.min(RISE, Math.max(90, stage / 2 + 110));
  const path = flight(t, turns, rise);
  const lift = result.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });
  const chosen = phase === 'choose';

  const heading =
    phase === 'start'
      ? 'Who won the toss?'
      : phase === 'call'
        ? 'Who calls?'
        : phase === 'flight'
          ? `${names[caller]} called ${callRef.current}`
          : `${names[winner]} won`;
  // One line, always: a long name takes the type down a size rather than wrapping and pushing the cards.
  const headingSize = Math.max(24, Math.min(34, Math.floor((34 * 17) / Math.max(17, heading.length))));

  const sideProps = (s: Side) => {
    if (phase === 'start') return { onPress: () => wonOnField(s), label: `${names[s]} won the toss` };
    if (phase === 'call')
      return {
        onPress: () => setCaller(s),
        label: `${names[s]} calls`,
        selected: caller === s,
        dim: caller !== s,
        mark: caller === s ? { icon: 'checkmark' as const, text: 'Calls' } : null,
      };
    if (phase === 'flight') return { label: names[s], dim: caller !== s, mark: caller === s ? { icon: FACE_ICON[callRef.current], text: FACE_LABEL[callRef.current] } : null };
    return { label: s === winner ? `${names[s]} won the toss` : names[s], dim: s !== winner, mark: s === winner ? { icon: 'crown' as const, text: 'Won' } : null };
  };

  return (
    <Modal visible={visible} animationType={still ? 'none' : 'slide'} onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.lg }, wide && { paddingHorizontal: gutter }]}>
        {/* Taller than the screen, so its fade into the page falls below the foot and all of it stays colour. */}
        <View pointerEvents="none" style={styles.floodClip}>
          <Flood motif="kolam" tint={pairTint(names[0], names[1])} height={height / 0.58} />
        </View>
        {chosen && face && <Confetti count={34} height={height} />}

        <View style={[styles.column, wide && styles.columnWide]}>
          <View style={styles.head}>
            <GlassButton icon="close" label="Back to the teams" onPress={onClose} />
            <Text style={styles.title}>Toss</Text>
            <View style={{ width: 44 }} />
          </View>

          <Text style={[styles.heading, { fontSize: headingSize, letterSpacing: -headingSize * 0.035 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} accessibilityRole="header" accessibilityLiveRegion="polite">
            {heading}
          </Text>

          <View style={styles.faceOff}>
            <SideCard name={names[0]} {...sideProps(0)} />
            <SideCard name={names[1]} {...sideProps(1)} />
            <View style={styles.vs} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <Text style={styles.vsText}>VS</Text>
            </View>
          </View>

          <View style={styles.stage} onLayout={(e) => setStage(e.nativeEvent.layout.height)}>
            {/* Called on the field: the coin here played no part, so it steps back. */}
            <View style={[styles.coinSpot, chosen && !face && { opacity: 0.35 }]}>
              <Animated.View style={[styles.shadow, { opacity: path.shadow, transform: [{ scaleX: path.shadow }] }]} />
              <Animated.View style={{ transform: [{ translateY: path.translateY }, { scale: Animated.multiply(path.scale, land) }] }}>
                <Animated.View style={[styles.coin, { transform: [{ scaleY: path.scaleY }] }]}>
                  <View style={styles.coinEdge} />
                  <Animated.View style={[StyleSheet.absoluteFill, { opacity: path.heads }]}>
                    <CoinFace face="heads" />
                  </Animated.View>
                  <Animated.View style={[StyleSheet.absoluteFill, { opacity: path.tails }]}>
                    <CoinFace face="tails" />
                  </Animated.View>
                </Animated.View>
              </Animated.View>
            </View>
            <Animated.View style={[styles.faceTag, { opacity: chosen && face ? result : 0 }]}>
              <Text style={styles.faceText}>{face ? `${FACE_LABEL[face]}!` : ' '}</Text>
            </Animated.View>
          </View>

          <View style={styles.panel}>
            {phase === 'start' && (
              <View style={styles.row}>
                <Pill icon="sync-outline" label="Toss the coin" onPress={() => setPhase('call')} />
              </View>
            )}

            {phase === 'call' && (
              <>
                <View style={styles.row}>
                  {(['heads', 'tails'] as Face[]).map((f) => (
                    <Pill key={f} tall icon={FACE_ICON[f]} label={FACE_LABEL[f]} a11y={`${f}, and toss`} onPress={() => toss(f)} />
                  ))}
                </View>
                <View style={styles.row}>
                  <Pill glass icon="chevron-back" label="Back" onPress={() => setPhase('start')} />
                </View>
              </>
            )}

            {phase === 'flight' && <Text style={styles.air}>In the air…</Text>}

            {chosen && (
              <Animated.View style={{ gap: space.md, opacity: result, transform: [{ translateY: lift }] }}>
                <Text style={styles.ask}>Bat or bowl?</Text>
                <View style={styles.row}>
                  {(['bat', 'bowl'] as const).map((c) => (
                    <PressableScale
                      key={c}
                      scaleTo={0.96}
                      wrapStyle={{ flex: 1 }}
                      accessibilityLabel={c === 'bat' ? 'Bat first' : 'Bowl first'}
                      onPress={() => {
                        tap('success');
                        onDone({ winner: String(winner) as '0' | '1', choice: c });
                      }}
                      style={[styles.pill, styles.pillWhite, styles.choice]}
                    >
                      <Icon name={c === 'bat' ? 'cricket' : 'baseball'} size={26} color={BLACK} />
                      <Text style={styles.choiceText}>{c === 'bat' ? 'Bat' : 'Bowl'}</Text>
                    </PressableScale>
                  ))}
                </View>
                <View style={styles.row}>
                  <Pill glass icon="arrow-undo" label="Change the toss" onPress={() => setPhase('start')} />
                </View>
              </Animated.View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.lg, overflow: 'hidden' },
  // Clipped on its own, so the page itself is never taller than the screen (and can't be scrolled).
  floodClip: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' },
  column: { flex: 1, gap: space.lg },
  columnWide: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: WHITE, fontSize: 17, ...font.semibold },
  heading: { color: WHITE, lineHeight: 40, ...font.heavy, marginTop: space.sm },
  faceOff: { flexDirection: 'row', gap: space.md, marginTop: space.sm },
  vs: {
    position: 'absolute',
    left: '50%',
    top: 64,
    marginLeft: -24,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: WHITE,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 6px 18px rgba(0,0,0,0.25)',
  },
  vsText: { color: BLACK, fontSize: 16, ...font.heavy, fontStyle: 'italic', letterSpacing: -0.6 },
  card: { borderRadius: 28, alignItems: 'center', paddingTop: space.xl, paddingBottom: space.lg, paddingHorizontal: space.md, gap: space.md },
  cardOn: { borderColor: 'rgba(255,255,255,0.7)', borderWidth: 1.5 },
  disc: { width: 92, height: 92, borderRadius: 46, alignItems: 'center', justifyContent: 'center' },
  cardName: { color: WHITE, fontSize: 19, lineHeight: 23, letterSpacing: -0.4, ...font.heavy, textAlign: 'center', minHeight: 44 },
  mark: { position: 'absolute', top: -12, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 4, height: 26, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: WHITE, boxShadow: '0px 4px 12px rgba(0,0,0,0.2)' },
  markText: { color: BLACK, fontSize: 13, ...font.bold },
  stage: { flex: 1, minHeight: COIN + 56, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  coinSpot: { alignItems: 'center', justifyContent: 'flex-end' },
  shadow: { position: 'absolute', bottom: -12, width: COIN * 0.7, height: 14, borderRadius: 7, backgroundColor: 'rgba(0,0,0,0.22)' },
  coin: { width: COIN, height: COIN },
  coinEdge: { position: 'absolute', left: 0, top: 5, width: COIN, height: COIN, borderRadius: COIN / 2, backgroundColor: '#8A5F0E' },
  coinFace: {
    width: COIN,
    height: COIN,
    borderRadius: COIN / 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: '#A87517',
  },
  coinRing: { position: 'absolute', left: 10, top: 10, right: 10, bottom: 10, borderRadius: COIN, borderWidth: 2, borderColor: 'rgba(107,71,8,0.4)' },
  faceTag: { marginTop: space.xl },
  faceText: { color: WHITE, fontSize: 28, letterSpacing: -0.8, ...font.heavy },
  panel: { gap: space.md },
  row: { flexDirection: 'row', justifyContent: 'center', gap: space.md },
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 56, borderRadius: radius.pill },
  pillWhite: { backgroundColor: WHITE, boxShadow: '0px 10px 30px rgba(0,0,0,0.25)' },
  pillTall: { height: 72 },
  pillGlass: { height: 44, paddingHorizontal: 20 },
  pillText: { color: BLACK, fontSize: 17, ...font.semibold },
  pillTextTall: { fontSize: 20, ...font.heavy, letterSpacing: -0.4 },
  air: { color: 'rgba(255,255,255,0.75)', fontSize: 20, ...font.semibold, textAlign: 'center', height: 56, lineHeight: 56 },
  ask: { color: 'rgba(255,255,255,0.8)', fontSize: 17, ...font.semibold, textAlign: 'center' },
  choice: { height: 76, borderRadius: 26 },
  choiceText: { color: BLACK, fontSize: 22, letterSpacing: -0.5, ...font.heavy },
});
