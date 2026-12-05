import { Icon } from './Icon.tsx';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { InningsState } from '../engine/engine.ts';
import type { BallEvent, Extra, Match } from '../engine/types.ts';
import { useClubSync } from '../store/sync.tsx';
import { colors, font, radius, space, type } from '../theme.ts';
import { Pulse } from './motion.tsx';
import { FadeIn, PressableScale, Segmented, tap } from './ui.tsx';

// The scoring pad, in the thumb zone: this over on top, the extras in one segmented row with Undo and More beside them,
// then one grid of same-size keys (0 1 2 3, then 4 6 and a two-wide red Wicket). Presentation only: it hands finished balls to the screen.

export type PadMode = Extra | 'bouncer';

/** What OUT was pressed with: an extra picked first, or a bounce and its call. */
export type Armed = { mode: Extra | null; bouncer?: 'fair' | 'wide' };

const EXTRAS: { value: PadMode; label: string; name: string; kbd?: string }[] = [
  { value: 'wide', label: 'Wide', name: 'Wide', kbd: 'D' },
  { value: 'noball', label: 'No ball', name: 'No ball', kbd: 'N' },
  { value: 'bouncer', label: 'Bounce', name: 'Bounce' },
];

const MODE_HINT: Record<Extra, string> = {
  wide: 'Wide · tap Wd',
  noball: 'No ball · runs off the bat',
  bye: 'Bye · runs they ran',
  legbye: 'Leg bye · runs they ran',
};

const ordinal = (n: number) => `${n}${[, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;

export type Bounce = { choice: boolean; hint: string; calledAs: 'wide' | 'noball' };

/** How the next bounce counts: the umpire's call (fair or wide) while the over's allowance lasts, then called. */
export function bounceInfo(match: Match, s: InningsState): Bounce {
  const rule = match.rules.bouncer ?? { fair: 1, calledAs: 'noball' as const };
  const left = rule.fair - s.bouncersThisOver;
  return left > 0
    ? { choice: true, calledAs: rule.calledAs, hint: `Bounce · umpire’s call: fair or wide · ${left === 1 ? 'the next one is' : `${left} left, then`} a ${rule.calledAs === 'wide' ? 'wide' : 'no ball'}` }
    : {
        choice: false,
        calledAs: rule.calledAs,
        hint: `${ordinal(s.bouncersThisOver + 1)} bounce: ${rule.calledAs === 'wide' ? 'a wide · tap Wd' : 'a no ball'}`,
      };
}

type KeyVariant = 'plain' | 'dot' | 'four' | 'six' | 'out' | 'mode';

/**
 * Each key's fill and ink, in the ball chips' own language: runs are calm neutral keys, a four is ringed in the label
 * colour, a six filled with it, the wicket red, and an armed extra violet.
 */
const KEY_TONE: Record<KeyVariant, { bg: string; fg: string; edge?: string }> = {
  plain: { bg: colors.surfaceHi, fg: colors.text },
  dot: { bg: colors.surfaceHi, fg: colors.muted },
  four: { bg: colors.surfaceHi, fg: colors.text, edge: colors.text },
  six: { bg: colors.text, fg: colors.surface },
  out: { bg: colors.danger, fg: colors.onAccent },
  mode: { bg: colors.violetDim, fg: colors.violet, edge: colors.violet },
};
/** Held down, a key takes a wash of the label colour: darker in light, lighter in dark. */
const PRESSED = `rgba(${colors.ink},0.16)`;

/** A big rounded key: it sinks and darkens under the thumb, so a tap is felt and seen. */
function Key({
  label,
  sub,
  onPress,
  disabled,
  variant = 'plain',
  height,
  kbd,
  a11y,
  icon,
}: {
  icon?: 'arrow-undo';
  label: string;
  sub?: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: KeyVariant;
  height: number;
  kbd?: string;
  a11y?: string;
}) {
  const tone = KEY_TONE[variant];
  const big = height >= 80;
  const word = label.length > 2;
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: Platform.OS !== 'web', speed: 50, bounciness: 6 }).start();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? (sub ? `${label} ${sub}` : label)}
      accessibilityState={{ disabled }}
      disabled={disabled}
      style={{ flex: 1 }}
      onPressIn={() => to(0.93)}
      onPressOut={() => to(1)}
      onPress={onPress}
    >
      {({ pressed }) => (
        <Animated.View
          style={[
            k.key,
            { height, backgroundColor: tone.bg, opacity: disabled ? 0.28 : 1, transform: [{ scale }] },
            tone.edge && { borderWidth: 2.5, borderColor: tone.edge },
          ]}
        >
          {pressed && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: PRESSED }]} />}
          {icon && <Icon name={icon} size={big ? 26 : 22} color={tone.fg} />}
          <Text
            style={[
              k.text,
              { color: tone.fg, fontSize: big ? 40 : 34, lineHeight: big ? 46 : 40 },
              word && { fontSize: big ? 30 : 26, lineHeight: big ? 36 : 32, letterSpacing: -0.5 },
              icon && { fontSize: 13, lineHeight: 17, ...font.semibold, letterSpacing: 0, marginTop: 2 },
            ]}
          >
            {label}
          </Text>
          {sub && <Text style={[k.sub, { color: tone.fg }]}>{sub}</Text>}
          {kbd && <Text style={[k.kbd, { color: tone.fg }]}>{kbd}</Text>}
        </Animated.View>
      )}
    </Pressable>
  );
}

/** Free hit and hat-trick ball: a slim banner above the pad. */
export function Banner({ tone, title, body }: { tone: 'volt' | 'red'; title: string; body: string }) {
  const red = tone === 'red';
  return (
    <FadeIn>
      <View style={[k.banner, { backgroundColor: red ? colors.dangerDim : colors.accentDim }]}>
        <Pulse color={red ? colors.danger : colors.accent} size={7} />
        <Text style={[k.bannerTitle, { color: red ? colors.danger : colors.accentInk }]}>{title}</Text>
        <Text numberOfLines={1} style={[k.bannerBody, { color: colors.text }]}>
          {body}
        </Text>
      </View>
    </FadeIn>
  );
}

/** What each run key says to a screen reader: the figure and the word, as the keys used to show them. */
const RUN_WORD: Record<number, string> = { 0: 'Dot', 1: 'Run', 2: 'Runs', 3: 'Runs', 4: 'Four', 6: 'Six' };

/**
 * The scoring pad. One strip on top (this over, given as `header`; or, with an extra armed, what that extra does), the
 * extras as one segmented row with `aside` (Undo, More) beside it, then a grid of keys all the same size: 0 1 2 3, then
 * 4 6 and a two-wide Wicket. Nothing moves or changes size between balls.
 */
export function Pad({
  onBall,
  onWicket,
  bounce,
  extraRun,
  big,
  shortcuts,
  hints,
  onUndo,
  header,
  undoKey,
}: {
  onBall: (b: BallEvent) => void;
  /** OUT: the extra or bounce armed before it goes with the wicket, so it isn't lost. */
  onWicket: (armed: Armed) => void;
  bounce: Bounce;
  extraRun: number;
  big?: boolean;
  shortcuts?: boolean;
  hints?: boolean;
  onUndo?: () => void;
  /** The strip on top of the pad (this over), swapped for the armed extra's line while one is picked. */
  header?: ReactNode;
  /** Undo as a key of its own, the fourth on the bottom row: always there, always in the same place. */
  undoKey?: { label: string; disabled: boolean; onPress: () => void };
}) {
  const [mode, setMode] = useState<PadMode | null>(null);
  const [call, setCall] = useState<'fair' | 'wide'>('fair');
  const score = (r: number) => {
    tap(r >= 4 ? 'heavy' : 'light');
    onBall(mode === 'bouncer' ? { type: 'ball', runs: r, bouncer: bounce.choice ? call : 'fair' } : { type: 'ball', runs: r, extra: mode ?? undefined });
    setMode(null);
    setCall('fair');
  };
  const out = () => {
    tap('warning');
    onWicket(mode === 'bouncer' ? { mode: null, bouncer: bounce.choice ? call : 'fair' } : { mode });
    setMode(null);
    setCall('fair');
  };
  const clear = () => {
    setMode(null);
    setCall('fair');
  };
  const byes = mode === 'bye' || mode === 'legbye';
  // A wide is the one wide run the rules give and nothing more (turf: nobody runs on a wide). A bounce called wide too.
  const wide = mode === 'wide' || (mode === 'bouncer' && (bounce.choice ? call === 'wide' : bounce.calledAs === 'wide'));
  const blocked = (r: number) => (byes && r === 0) || (wide && r > 0);
  const h = big ? 84 : 74;
  const runKey = (r: number) => {
    const kbd = hints ? String(r) : undefined;
    if (wide && r === 0)
      return <Key key={r} label="Wd" sub={extraRun ? `+${extraRun} run` : 'No run'} variant="mode" height={h} kbd={kbd} onPress={() => score(0)} />;
    return (
      <Key
        key={r}
        label={String(r)}
        a11y={!mode ? `${r} ${RUN_WORD[r]}` : undefined}
        variant={mode ? 'mode' : r === 4 ? 'four' : r === 6 ? 'six' : r === 0 ? 'dot' : 'plain'}
        disabled={blocked(r)}
        height={h}
        kbd={kbd}
        onPress={() => score(r)}
      />
    );
  };

  // The keyboard does what the keys do. Read fresh each render, so it always sees the mode picked.
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  onKey.current = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const el = e.target as HTMLElement | null;
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
    const key = e.key.toLowerCase();
    if (/^[0-46]$/.test(key)) {
      if (!blocked(Number(key))) score(Number(key));
    } else if (key === 'w') out();
    else if (key === 'd' || key === 'n') setMode((m) => (m === (key === 'd' ? 'wide' : 'noball') ? null : key === 'd' ? 'wide' : 'noball'));
    else if (key === 'escape') {
      setMode(null);
      setCall('fair');
    } else if ((key === 'u' || key === 'backspace') && onUndo) onUndo();
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    if (!shortcuts || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const listen = (e: KeyboardEvent) => onKey.current(e);
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, [shortcuts]);

  // The strip on top keeps one height: this over, or the armed extra's line (a bounce's umpire's call to pick).
  const clearPill = (
    <PressableScale accessibilityLabel="Clear the extra" hitSlop={8} onPress={clear} style={k.clearPill}>
      <Icon name="close" size={13} color={colors.violet} />
      <Text style={k.clear}>Clear</Text>
    </PressableScale>
  );
  const strip =
    mode === 'bouncer' && bounce.choice ? (
      <View style={k.stripRow} accessibilityLabel={bounce.hint}>
        <View style={{ flex: 1 }}>
          <Segmented
            value={call}
            onChange={setCall}
            options={[
              { value: 'fair', label: 'Fair ball' },
              { value: 'wide', label: 'Wide' },
            ]}
          />
        </View>
        {clearPill}
      </View>
    ) : mode ? (
      <View style={k.stripRow}>
        <View style={k.modeDot} />
        <Text numberOfLines={1} style={k.modeHint}>
          {mode === 'bouncer' ? bounce.hint : MODE_HINT[mode]}
        </Text>
        {clearPill}
      </View>
    ) : (
      header ?? null
    );

  return (
    <View style={k.pad}>
      <View style={[k.strip, big && { height: 48 }]}>{strip}</View>
      <View style={k.toolRow}>
        {/* The extras, one segmented row: pick one, then the runs. */}
        <View style={[k.extrasRow, big && { height: 52 }]}>
          {EXTRAS.map((e) => {
            const on = mode === e.value;
            return (
              <PressableScale
                key={e.value}
                accessibilityLabel={e.name}
                accessibilityState={{ selected: on }}
                scaleTo={0.92}
                wrapStyle={{ flex: 1 }}
                onPress={() => setMode(on ? null : e.value)}
                style={[k.extraKey, on && k.extraKeyOn]}
              >
                <Text numberOfLines={1} style={[k.extraText, big && { fontSize: 17 }, on && { color: colors.onAccent }]}>
                  {e.label}
                </Text>
                {hints && e.kbd && <Text style={[k.kbd, { top: 3, right: 8 }, on && { color: colors.onAccent }]}>{e.kbd}</Text>}
              </PressableScale>
            );
          })}
        </View>
      </View>
      {/* Two halves per row, so the two-wide Wicket lines up exactly under 2 and 3. */}
      <View style={k.grid}>
        <View style={k.half}>{[0, 1].map((r) => runKey(r))}</View>
        <View style={k.half}>{[2, 3].map((r) => runKey(r))}</View>
      </View>
      <View style={k.grid}>
        <View style={k.half}>
          {runKey(4)}
          {runKey(6)}
        </View>
        <View style={k.half}>
          {undoKey ? (
            <>
              <Key label="Out" a11y="OUT" variant="out" height={h} kbd={hints ? 'W' : undefined} onPress={out} />
              <Key icon="arrow-undo" label="Undo" a11y={undoKey.label} variant="plain" height={h} disabled={undoKey.disabled} onPress={undoKey.onPress} />
            </>
          ) : (
            <Key label="Wicket" a11y="OUT" variant="out" height={h} kbd={hints ? 'W' : undefined} onPress={out} />
          )}
        </View>
      </View>
    </View>
  );
}

/** Undo, More for the rare actions, and the club sync. `onTint`: on a team-colour flood, as glass with white type. */
export function UndoBar({
  canUndo: undoable,
  onUndo,
  onMore,
  label = 'Undo last ball',
  onTint,
}: {
  canUndo: boolean;
  onUndo: () => void;
  /** Opens the More menu (rain, DLS, retire, swap strike, penalty, dead ball, end innings). */
  onMore?: () => void;
  label?: string;
  onTint?: boolean;
}) {
  const ink = onTint ? '#FFFFFF' : colors.text;
  const pill = [k.undoPill, onTint && k.undoPillTint];
  return (
    <View style={k.undoBar}>
      <PressableScale accessibilityLabel={label} disabled={!undoable} hitSlop={4} scaleTo={0.94} onPress={onUndo} style={[...pill, undoable && !onTint && k.undoPillOn]}>
        <Icon name="arrow-undo" size={17} color={ink} />
        <Text style={[k.undoText, onTint && { color: ink }]}>Undo</Text>
      </PressableScale>
      {onMore && (
        <PressableScale accessibilityLabel="More: rain, DLS, retire, swap strike, penalty, dead ball, end innings" hitSlop={4} scaleTo={0.94} onPress={onMore} style={pill}>
          <Icon name="ellipsis-horizontal" size={18} color={ink} />
          <Text style={[k.undoText, onTint && { color: ink }]}>More</Text>
        </PressableScale>
      )}
      <View style={{ flex: 1 }} />
      <SyncBadge onTint={onTint} />
    </View>
  );
}

/** Whether this phone's balls have reached the club. Nothing where there's no club sync (a test copy, signed out). */
export function SyncBadge({ onTint, iconOnly }: { onTint?: boolean; iconOnly?: boolean }) {
  const sync = useClubSync();
  if (sync.status === 'unavailable' || !sync.user) return null;
  const waiting = !sync.online || sync.pending;
  const tint = onTint ? '#FFFFFF' : waiting ? colors.gold : colors.muted;
  return (
    <View
      style={k.syncBadge}
      accessibilityLiveRegion="polite"
      accessibilityLabel={iconOnly ? (waiting ? 'Waiting for signal' : 'Saved') : undefined}
    >
      <Icon name={waiting ? 'cloud-offline-outline' : 'cloud-done-outline'} size={15} color={tint} />
      {!iconOnly && <Text style={[k.syncText, { color: tint }]}>{waiting ? 'Waiting for signal' : 'Saved'}</Text>}
    </View>
  );
}

const k = StyleSheet.create({
  pad: { gap: space.sm },
  grid: { flexDirection: 'row', gap: space.sm },
  half: { flex: 1, flexDirection: 'row', gap: space.sm },
  key: { borderRadius: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  text: { ...font.heavy, letterSpacing: -1, ...type.num },
  sub: { fontSize: 12, ...font.semibold, marginTop: -2, opacity: 0.85 },
  kbd: { position: 'absolute', top: 7, right: 11, fontSize: 11, ...font.bold, opacity: 0.6 },
  strip: { height: 44, justifyContent: 'center' },
  stripRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs },
  modeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.violet },
  modeHint: { flex: 1, fontSize: 15, ...font.semibold, color: colors.violet },
  clearPill: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.violetDim },
  clear: { fontSize: 13, ...font.semibold, color: colors.violet },
  toolRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  extrasRow: { flex: 1, flexDirection: 'row', gap: 2, height: 46, padding: 3, borderRadius: radius.pill, backgroundColor: colors.inset },
  extraKey: { flex: 1, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  extraKeyOn: { backgroundColor: colors.violet },
  extraText: { color: colors.text, fontSize: 15, ...font.semibold },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.pill, paddingHorizontal: space.lg, height: 40, marginBottom: space.sm },
  bannerTitle: { ...font.heavy, fontSize: 15 },
  bannerBody: { flex: 1, ...font.regular, fontSize: 13 },
  undoBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.sm },
  undoPill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.inset },
  undoPillOn: { backgroundColor: colors.surfaceHi, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderHi },
  undoPillTint: { backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)' },
  undoText: { color: colors.text, fontSize: 15, ...font.semibold },
  syncBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  syncText: { color: colors.muted, fontSize: 13, ...font.medium },
});
