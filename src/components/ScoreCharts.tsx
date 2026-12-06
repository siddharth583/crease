import { Icon } from './Icon.tsx';
import { type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Line, Text as SvgText } from 'react-native-svg';
import { playerName, type InningsState, type MatchState } from '../engine/engine.ts';
import type { Match } from '../engine/types.ts';
import { colors, font, ink, isDay, ownTeamTheme, radius, space, tintToward, type } from '../theme.ts';
import { GrowBar, PopIn } from './motion.tsx';
import { Card, SectionLabel } from './ui.tsx';

// The scorecard's charts and their shared pieces: a draw-in reveal, a one-line takeaway, cricket-word axes.

/** Every chart's height, and the room kept for the axes: the values sit on the trailing side, as in Apple's Health. */
export const CHART_H = 172;
export const AXIS_L = 6;
export const AXIS_B = 22;
export const AXIS_T = 10;
export const AXIS_R = 36;

/** The system font for SVG labels: the browser would otherwise draw them in its serif default. */
export const AXIS_FONT = Platform.OS === 'web' ? (font.medium.fontFamily as string) : undefined;

/**
 * Apple's system colours, light and dark, as its own charts use them (Screen Time, Health, Battery): vivid, each kind
 * its own hue, never a ramp of one colour.
 */
const sys = {
  gray: isDay ? '#C7C7CC' : '#48484A',
};

/**
 * What a ball was, in one colour wherever a chart shows it: a quiet grey dot, the running in cool colours, the
 * boundaries warm and loud. Every chart of shots reads the same.
 */
// One hue, stepped: Apple keeps a chart's parts in one family and lets strength carry the order. The match is the
// app's own (pitch green), so a six is the deepest green, a four a step lighter, the running lighter still, a dot
// the system grey and an extra a neutral grey: the same everywhere a chart shows a ball.
const BASE = isDay ? '#248A3D' : '#30D158';
const stepOf = (by: number) => tintToward(BASE, by, colors.surface);
export const shotColors = {
  dot: sys.gray,
  one: stepOf(0.7),
  two: stepOf(0.58),
  three: stepOf(0.46),
  extra: isDay ? '#8E8E93' : '#8D8D93',
  four: stepOf(0.28),
  six: BASE,
};

/** Categories with no order of their own (how a batter was out): the commonest strongest, then lighter steps. */
export const categoryColors = [BASE, stepOf(0.3), stepOf(0.5), stepOf(0.65), stepOf(0.75), stepOf(0.82), stepOf(0.88)];

/**
 * The colours two sides are drawn in: each its own team colour, else the two data colours (cyan, purple). Never the
 * app's green, which means tap me. Two sides in the same colour: the second falls back to the label colour.
 */
export function sideColors(names: string[]): string[] {
  const out = names.map((n, i) => ownTeamTheme(n)?.accent ?? (i === 0 ? colors.cyan : colors.violet));
  if (out.length > 1 && out[1] === out[0]) out[1] = colors.text;
  return out;
}

/**
 * A smooth line through the points (monotone cubic, so it never overshoots a value: a total never seems to dip), as an
 * SVG path.
 */
export function smoothPath(p: [number, number][]) {
  const n = p.length;
  if (!n) return '';
  if (n === 1) return `M${p[0][0]},${p[0][1]}`;
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(p[i + 1][0] - p[i][0]);
    m.push(dx[i] ? (p[i + 1][1] - p[i][1]) / dx[i] : 0);
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) {
    t.push(m[i - 1] * m[i] <= 0 || !dx[i] || !dx[i - 1] ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]));
  }
  t.push(m[n - 2]);
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${p[i][0] + h},${p[i][1] + t[i] * h} ${p[i + 1][0] - h},${p[i + 1][1] - t[i + 1] * h} ${p[i + 1][0]},${p[i + 1][1]}`;
  }
  return d;
}

/** The overs worth a label along the bottom: a handful, whatever the length of the match. */
export const overTicks = (overs: number) => {
  const step = overs <= 6 ? 1 : overs <= 12 ? 2 : overs <= 25 ? 5 : 10;
  const out: number[] = [];
  for (let o = 0; o <= overs; o += step) out.push(o);
  return out;
};

/** A round number at or above the peak, so the runs axis reads 0, 50, 100 and not 0, 47, 94. */
export const niceTop = (peak: number) => {
  const step = peak <= 30 ? 10 : peak <= 100 ? 20 : peak <= 250 ? 50 : 100;
  return Math.max(step, Math.ceil(peak / step) * step);
};

/**
 * Apple's chart grid in SVG: a few dashed hairlines, a solid one at zero, each value small and grey on the trailing
 * side.
 */
export function SvgGrid({ W, ticks }: { W: number; ticks: { y: number; label: string; base?: boolean }[] }) {
  return (
    <>
      {ticks.map((t) => (
        <Line key={`l${t.label}`} x1={AXIS_L} x2={W - AXIS_R} y1={t.y} y2={t.y} stroke={colors.border} strokeWidth={1} strokeDasharray={t.base ? undefined : '2 3'} />
      ))}
      {ticks.map((t) => (
        <SvgText key={`t${t.label}`} x={W - AXIS_R + 6} y={t.y + 4} fontSize={11} fontFamily={AXIS_FONT} fill={colors.faint} textAnchor="start">
          {t.label}
        </SvgText>
      ))}
    </>
  );
}

/** A reference line (a target, an average): dashed, with a small bold label at its trailing end. */
export function SvgRule({ W, y, label }: { W: number; y: number; label: string }) {
  return (
    <>
      <Line x1={AXIS_L} x2={W - AXIS_R} y1={y} y2={y} stroke={colors.text} strokeOpacity={0.55} strokeWidth={1.5} strokeDasharray="4 3" />
      <SvgText x={W - AXIS_R} y={y - 5} fontSize={11} fontFamily={AXIS_FONT} fontWeight="700" fill={colors.text} textAnchor="end">
        {label}
      </SvgText>
    </>
  );
}

/** The over numbers along the bottom of an SVG chart, a handful of them. */
export function SvgOvers({ overs, x }: { overs: number; x: (over: number) => number }) {
  return (
    <>
      {overTicks(Math.round(overs)).map((o) => (
        <SvgText key={o} x={x(o)} y={CHART_H - 6} fontSize={11} fontFamily={AXIS_FONT} fill={colors.faint} textAnchor="middle">
          {o}
        </SvgText>
      ))}
    </>
  );
}

/** A chart's drawing area. It used to be revealed from the left; now it's drawn straight away. */
export function DrawIn({ children, width, height }: { children: ReactNode; width: number; height: number; delay?: number; duration?: number }) {
  return <View style={{ width, height }}>{children}</View>;
}

/** A box at its share of its parent's width (or height), with its children inside. */
export function Grow({ share, vertical, style, children }: { share: number; vertical?: boolean; delay?: number; duration?: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const pct = `${Math.max(0, Math.min(1, share)) * 100}%` as const;
  return <View style={[style, vertical ? { height: pct } : { width: pct }]}>{children}</View>;
}

/** The one plain-English sentence under a chart: what it says. */
export function Takeaway({ text }: { text: string }) {
  return (
    <View style={styles.takeWrap}>
      <View style={styles.take}>
        <Icon name="sparkles" size={13} color={colors.gold} style={{ marginTop: 2 }} />
        <Text style={styles.takeText}>{text}</Text>
      </View>
    </View>
  );
}

/** A chart's title, its card and its takeaway. */
export function ChartCard({ title, right, children, takeaway, flush }: { title: string; right?: ReactNode; children: ReactNode; takeaway?: string; flush?: boolean }) {
  return (
    <>
      <SectionLabel flush={flush} right={right}>
        {title}
      </SectionLabel>
      <Card style={styles.chartCard}>
        {children}
        {takeaway ? <Takeaway text={takeaway} /> : null}
      </Card>
    </>
  );
}

/** The key under a chart, Apple's way: a small dot of each colour and its name; a reference line as a short dash. */
export const Legend = ({ items }: { items: { color: string; label: string; dash?: boolean }[] }) => (
  <View style={styles.legend}>
    {items.map((l) => (
      <View key={l.label} style={styles.legendItem}>
        <View style={l.dash ? [styles.legendDash, { borderColor: l.color }] : [styles.legendDot, { backgroundColor: l.color }]} />
        <Text style={styles.legendText}>{l.label}</Text>
      </View>
    ))}
  </View>
);

/** Runs of an innings' log sorted into what each ball was: dot, 1s, 2s (and 3s), 4s, 6s, or an extra. */
export function runMix(s: InningsState) {
  const mix = { dots: 0, ones: 0, twos: 0, fours: 0, sixes: 0, extras: 0 };
  for (const d of s.log) {
    const b = d.ball;
    if (b.wicket?.kind === 'retired') continue;
    if (b.extra) mix.extras++;
    else if (b.runs === 0) mix.dots++;
    else if (b.runs === 1) mix.ones++;
    else if (b.runs === 4) mix.fours++;
    else if (b.runs >= 6) mix.sixes++;
    else mix.twos++;
  }
  const total = mix.dots + mix.ones + mix.twos + mix.fours + mix.sixes + mix.extras;
  const boundaryRuns = mix.fours * 4 + mix.sixes * 6;
  return { ...mix, total, boundaryShare: s.runs ? boundaryRuns / s.runs : 0 };
}

const side = (s: InningsState) => s.battingTeam.name;

/**
 * Runs per over as bars, both innings side by side in each over in their sides' colours, the overs a wicket fell marked
 * underneath, and the match's runs an over as a dashed rule.
 */
export function Manhattan({ state }: { state: MatchState }) {
  const lines = state.innings.slice(0, 2).filter((s) => s.legalBalls > 0);
  if (!lines.length) return null;
  const overs = Math.max(...lines.map((s) => Math.ceil(s.maxBalls / 6)));
  const peak = Math.max(6, ...lines.flatMap((s) => s.overTotals.map((o) => o.runs)));
  const top = niceTop(peak);
  const BH = 132;
  const tints = sideColors(lines.map(side));
  const ticks = overTicks(overs);
  const step = ticks[1] ?? 1;
  const rate = lines.reduce((n, s) => n + s.runs, 0) / Math.max(1, lines.reduce((n, s) => n + s.legalBalls, 0) / 6);

  let big = { runs: -1, over: 0, team: '' };
  lines.forEach((s) => s.overTotals.forEach((o, i) => o.runs > big.runs && s.overs[i]?.length && (big = { runs: o.runs, over: i + 1, team: side(s) })));
  const takeaway = big.runs >= 0 ? `Biggest over: ${big.runs} off over ${big.over}, ${big.team}.` : undefined;

  return (
    <ChartCard title="Runs per over" takeaway={takeaway}>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ flex: 1 }}>
          <View style={{ height: BH }} accessibilityLabel={`${lines.map((s) => `${side(s)} ${s.runs}`).join(', ')}; ${rate.toFixed(1)} an over`}>
            {[0, 0.5, 1].map((f) => (
              <View key={f} style={[styles.grid, { top: BH - f * BH }, f === 0 && styles.gridBase]} />
            ))}
            <View style={{ flexDirection: 'row', height: BH }}>
              {Array.from({ length: overs }, (_, i) => (
                <View key={i} style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 1, paddingHorizontal: 1.5 }}>
                  {lines.map((s, k) => (
                    <View key={k} style={{ flex: 1 }}>
                      <GrowBar vertical share={(s.overs[i]?.length ? s.overTotals[i]?.runs ?? 0 : 0) / top} trackStyle={{ height: BH }} style={[styles.mBar, { backgroundColor: tints[k] }]} />
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </View>
          {/* Where the wickets fell: a red dot under the bar of the innings it fell in. */}
          <View style={{ flexDirection: 'row', height: 16, alignItems: 'center' }}>
            {Array.from({ length: overs }, (_, i) => (
              <View key={i} style={{ flex: 1, flexDirection: 'row', paddingHorizontal: 1 }}>
                {lines.map((s, k) => (
                  <View key={k} style={{ flex: 1, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 1 }}>
                    {Array.from({ length: Math.min(3, s.overTotals[i]?.wickets ?? 0) }, (_, w) => (
                      <PopIn key={w} delay={700 + i * 28} turn={0}>
                        <View style={styles.wk} />
                      </PopIn>
                    ))}
                  </View>
                ))}
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row' }}>
            {Array.from({ length: overs }, (_, i) => (
              <Text key={i} style={[styles.axis, { flex: 1, textAlign: 'center' }]} numberOfLines={1}>
                {(i + 1) % step === 0 ? i + 1 : ''}
              </Text>
            ))}
          </View>
        </View>
        {/* The runs scale on the trailing side, as Apple's charts have it. */}
        <View style={{ width: AXIS_R - 6, height: BH }}>
          {[0, 0.5, 1].map((f) => (
            <Text key={f} style={[styles.axis, { position: 'absolute', left: 6, top: BH - f * BH - 8 }]}>
              {Math.round(top * f)}
            </Text>
          ))}
        </View>
      </View>
      <Legend items={[...lines.map((s, k) => ({ color: tints[k], label: side(s) })), { color: colors.danger, label: 'Wicket' }]} />
    </ChartCard>
  );
}

/** How each side's balls went: dots, singles, twos, fours, sixes, extras, as one stacked strip per innings. */
export function RunMix({ state }: { state: MatchState }) {
  const lines = state.innings.slice(0, 2).filter((s) => s.log.length > 0);
  if (!lines.length) return null;
  const kinds = [
    { key: 'dots', label: 'Dots', color: shotColors.dot },
    { key: 'ones', label: '1s', color: shotColors.one },
    { key: 'twos', label: '2s+', color: shotColors.two },
    { key: 'extras', label: 'Extras', color: shotColors.extra },
    { key: 'fours', label: '4s', color: shotColors.four },
    { key: 'sixes', label: '6s', color: shotColors.six },
  ] as const;
  const mixes = lines.map((s) => ({ s, m: runMix(s) }));
  const pc = (n: number) => `${Math.round(n * 100)}%`;
  let takeaway: string | undefined;
  if (mixes.length === 1) {
    const { s, m } = mixes[0];
    takeaway = `${side(s)}: ${pc(m.boundaryShare)} of runs in boundaries, ${pc(m.dots / Math.max(1, m.total))} dots.`;
  } else {
    const hard = mixes[0].m.boundaryShare >= mixes[1].m.boundaryShare ? mixes[0] : mixes[1];
    takeaway = `${side(hard.s)} hit ${pc(hard.m.boundaryShare)} of their runs in boundaries.`;
  }
  return (
    <ChartCard title="Where the runs came from" takeaway={takeaway}>
      <View style={{ gap: space.lg }}>
        {mixes.map(({ s, m }, r) => (
          <View key={r} style={{ gap: 8 }} accessibilityLabel={`${side(s)}: ${kinds.map((k) => `${m[k.key]} ${k.label}`).join(', ')}`}>
            <View style={styles.mixHead}>
              <Text style={styles.mixTeam} numberOfLines={1}>
                {side(s)}
              </Text>
              <Text style={styles.mixSub}>{m.total} balls</Text>
            </View>
            <View style={styles.mixBar}>
              {kinds.map((k) =>
                m[k.key] > 0 ? (
                  <View key={k.key} style={{ flex: m[k.key], backgroundColor: k.color, alignItems: 'center', justifyContent: 'center' }}>
                    {m[k.key] / Math.max(1, m.total) > 0.07 && (
                      <Text style={[styles.mixIn, k.key !== 'dots' && { color: colors.bg }]} numberOfLines={1}>
                        {m[k.key]}
                      </Text>
                    )}
                  </View>
                ) : null,
              )}
            </View>
          </View>
        ))}
        <View style={styles.mixCounts}>
          {kinds.map((k) => (
            <View key={k.key} style={styles.mixCount}>
              <View style={[styles.legendDot, { backgroundColor: k.color }]} />
              <Text style={styles.mixLabel}>{k.label}</Text>
            </View>
          ))}
        </View>
      </View>
    </ChartCard>
  );
}

/** The wickets as a timeline along the innings (the overs bowled filled in the side's colour), then each one in words. */
export function FallOfWickets({ match, s }: { match: Match; s: InningsState }) {
  if (!s.fallOfWickets.length) return null;
  const at = (over: string) => {
    const [o, b] = over.split('.').map(Number);
    return Math.min(1, (o * 6 + (b || 0)) / Math.max(1, s.maxBalls));
  };
  return (
    <>
      <SectionLabel>Fall of wickets</SectionLabel>
      <Card style={{ gap: space.md }}>
        <View>
          <View style={styles.fowTrack}>
            <View style={styles.fowLine}>
              <View style={{ width: `${Math.min(1, s.legalBalls / Math.max(1, s.maxBalls)) * 100}%`, height: '100%', borderRadius: 2, backgroundColor: sideColors([side(s)])[0] }} />
            </View>
            {s.fallOfWickets.map((f, i) => (
              <PopIn key={i} delay={250 + i * 90} turn={0} style={{ position: 'absolute', left: `${at(f.over) * 100}%`, marginLeft: -12, top: i % 2 ? 22 : 0 }}>
                <View accessibilityLabel={`Wicket ${f.wicket}: ${playerName(match, f.player)}, ${f.runs} runs, over ${f.over}`} style={styles.fowDot}>
                  <Text style={styles.fowDotText}>{f.wicket}</Text>
                </View>
              </PopIn>
            ))}
          </View>
          <View style={styles.fowAxis}>
            <Text style={styles.axis}>start</Text>
            <Text style={styles.axis}>{Math.round(s.maxBalls / 12)} ov</Text>
            <Text style={styles.axis}>{Math.round(s.maxBalls / 6)} ov</Text>
          </View>
        </View>
        <View style={{ gap: 8 }}>
          {s.fallOfWickets.map((f, i) => (
            <View key={i} style={styles.fowRow}>
              <Text style={styles.fowScore}>
                {f.runs}-{f.wicket}
              </Text>
              <Text style={styles.fowName} numberOfLines={1}>
                {playerName(match, f.player)}
              </Text>
              <Text style={styles.fowOver}>{f.over} ov</Text>
            </View>
          ))}
        </View>
      </Card>
    </>
  );
}

export const styles = StyleSheet.create({
  chartCard: { paddingVertical: space.lg, borderRadius: 24 },
  takeWrap: { marginTop: space.md, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  take: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  takeText: { flex: 1, color: colors.muted, fontSize: 13, lineHeight: 18, ...font.medium },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: 4, marginTop: space.md, justifyContent: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendDash: { width: 12, height: 0, borderTopWidth: 1.5, borderStyle: 'dashed' },
  legendText: { color: colors.muted, fontSize: 12, ...font.semibold },
  count: { color: colors.faint, fontSize: 12, ...font.medium },
  axis: { color: colors.faint, fontSize: 11, ...font.medium, ...type.num },
  wk: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.danger },
  grid: { position: 'absolute', left: 0, right: 0, height: 0, borderTopWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', borderColor: colors.border },
  gridBase: { borderStyle: 'solid' },
  mBar: { width: '100%', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  mixHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.sm },
  mixTeam: { flexShrink: 1, color: colors.text, fontSize: 15, ...font.bold },
  mixSub: { color: colors.faint, ...font.medium, fontSize: 12, ...type.num },
  mixBar: { flexDirection: 'row', height: 26, borderRadius: 8, overflow: 'hidden', gap: 2 },
  mixIn: { color: colors.text, fontSize: 11, ...font.bold, ...type.num },
  mixCounts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.md, rowGap: 4 },
  mixCount: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  mixLabel: { color: colors.muted, fontSize: 12, ...font.semibold },
  fowTrack: { height: 44, justifyContent: 'center' },
  fowLine: { height: 4, borderRadius: 2, backgroundColor: ink(0.08), overflow: 'hidden' },
  fowDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface },
  fowDotText: { color: '#FFFFFF', fontSize: 11, ...font.posterBlack },
  fowAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  fowRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  fowScore: { width: 56, color: colors.text, fontSize: 15, ...font.posterBlack, ...type.num },
  fowName: { flex: 1, color: colors.muted, fontSize: 13, ...font.medium },
  fowOver: { color: colors.faint, fontSize: 12, ...font.medium, ...type.num, borderRadius: radius.sm },
});
