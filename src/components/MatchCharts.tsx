import { Icon } from './Icon.tsx';
import { useId, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { oversText, playerName, type InningsState, type MatchState } from '../engine/engine.ts';
import { chaseTimeline, type ChasePoint } from '../engine/winProb.ts';
import type { Match } from '../engine/types.ts';
import { colors, font, ink, ownTeamTheme, radius, space, type } from '../theme.ts';
import { BallChip, Card, PressableScale, SectionLabel } from './ui.tsx';
import { CountUp, Tug } from './motion.tsx';
import { AXIS_B, AXIS_L, AXIS_R, AXIS_T, CHART_H as H, ChartCard, DrawIn, Grow, Legend, SvgGrid, SvgOvers, SvgRule, Takeaway, niceTop, shotColors, sideColors, smoothPath } from './ScoreCharts.tsx';

/** Both innings' runs over by over on one chart, each in its side's colour: the chase line catching the first one, or not. */
export function RunRace({ state }: { state: MatchState }) {
  // As wide as its card, whatever the phone: a fixed width spilt out of the card on a 360px screen.
  const [W, setW] = useState(0);
  const gid = `rr${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const lines = state.innings.slice(0, 2).filter((s) => s.legalBalls > 0);
  if (!lines.length) return null;
  const overs = Math.max(...lines.map((s) => s.maxBalls / 6));
  const target = state.innings[1].target ?? 0;
  const top = niceTop(Math.max(10, ...lines.map((s) => s.runs), target));
  const x = (over: number) => AXIS_L + (over / overs) * (W - AXIS_L - AXIS_R);
  const y = (runs: number) => H - AXIS_B - (runs / top) * (H - AXIS_B - AXIS_T);
  const tints = sideColors(lines.map((s) => s.battingTeam.name));

  const series = lines.map((s) => {
    let total = 0;
    const pts: [number, number][] = [[x(0), y(0)]];
    const wickets: [number, number][] = [];
    s.overTotals.forEach((o, i) => {
      total += o.runs;
      const done = i + 1 <= Math.ceil(s.legalBalls / 6);
      if (!done) return;
      const ox = i + 1 === Math.ceil(s.legalBalls / 6) && s.legalBalls % 6 ? i + (s.legalBalls % 6) / 6 : i + 1;
      pts.push([x(ox), y(total)]);
      for (let w = 0; w < o.wickets; w++) wickets.push([x(ox), y(total)]);
    });
    return { s, pts, wickets };
  });

  // The takeaway: who led at the halfway mark.
  const at = (s: InningsState, n: number) => s.overTotals.slice(0, n).reduce((t, o) => t + o.runs, 0);
  let takeaway: string;
  if (lines.length === 2) {
    const half = Math.max(1, Math.floor(Math.min(overs, Math.ceil(lines[1].legalBalls / 6) || overs) / 2));
    const a = at(lines[0], half);
    const b = at(lines[1], half);
    takeaway = a === b ? `Level at ${a} after ${half} overs.` : `${(a > b ? lines[0] : lines[1]).battingTeam.name} led ${Math.max(a, b)}–${Math.min(a, b)} after ${half} overs.`;
  } else {
    const s = lines[0];
    takeaway = `${s.battingTeam.name} ${s.runs}/${s.wickets} after ${oversText(s.legalBalls)} overs, ${((s.runs * 6) / Math.max(1, s.legalBalls)).toFixed(1)} an over.`;
  }

  return (
    <ChartCard title="Run race" takeaway={takeaway}>
      <View
        onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}
        style={{ height: H }}
        accessibilityLabel={series.map(({ s }) => `${s.battingTeam.name} ${s.runs}/${s.wickets}`).join(', ')}
      >
        {W > 0 && (
          <DrawIn width={W} height={H}>
            <Svg width={W} height={H}>
              <Defs>
                {/* The one gradient Apple allows on a chart: a soft wash under a line, its colour fading to nothing. */}
                {tints.map((c, i) => (
                  <LinearGradient key={i} id={`${gid}${i}`} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={c} stopOpacity={0.15} />
                    <Stop offset="1" stopColor={c} stopOpacity={0} />
                  </LinearGradient>
                ))}
              </Defs>
              <SvgGrid W={W} ticks={[0, 0.5, 1].map((f) => ({ y: y(top * f), label: String(Math.round(top * f)), base: f === 0 }))} />
              <SvgOvers overs={overs} x={x} />
              {target > 0 && lines.length === 2 && <SvgRule W={W} y={y(target)} label={`target ${target}`} />}
              {series.map(({ pts }, i) => {
                const last = pts[pts.length - 1];
                return <Path key={`a${i}`} d={`${smoothPath(pts)} L${last[0]},${y(0)} L${pts[0][0]},${y(0)} Z`} fill={`url(#${gid}${i})`} />;
              })}
              {series.map(({ pts, wickets }, i) => {
                const last = pts[pts.length - 1];
                return (
                  <Svg key={i}>
                    <Path d={smoothPath(pts)} fill="none" stroke={tints[i]} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
                    {wickets.map(([wx, wy], j) => (
                      <Circle key={j} cx={wx} cy={wy} r={3} fill={colors.danger} stroke={colors.surface} strokeWidth={1.5} />
                    ))}
                    <Circle cx={last[0]} cy={last[1]} r={5} fill={tints[i]} stroke={colors.surface} strokeWidth={2} />
                  </Svg>
                );
              })}
            </Svg>
          </DrawIn>
        )}
      </View>
      <Legend
        items={[
          ...series.map(({ s }, i) => ({ color: tints[i], label: `${s.battingTeam.name} ${s.runs}/${s.wickets}` })),
          { color: colors.danger, label: 'Wicket' },
        ]}
      />
    </ChartCard>
  );
}

const pct = (chance: number) => `${Math.round(chance * 100)}%`;

/** A chart as wide as its card: measured, so a fixed width never spills out on a small phone. */
function Plot({ children }: { children: (W: number) => React.ReactNode }) {
  const [W, setW] = useState(0);
  return (
    <View onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))} style={{ height: H }}>
      {W > 0 && <DrawIn width={W} height={H}>{children(W)}</DrawIn>}
    </View>
  );
}

/** The points as an SVG `points` string, split wherever a value is missing (the required rate has gaps once it's decided). */
const runs = (pts: ChasePoint[], at: (p: ChasePoint) => [number, number] | null): string[] => {
  const out: string[] = [];
  let cur: [number, number][] = [];
  for (const p of pts) {
    const xy = at(p);
    if (xy) cur.push(xy);
    else if (cur.length) (out.push(smoothPath(cur)), (cur = []));
  }
  if (cur.length) out.push(smoothPath(cur));
  return out;
};

/**
 * The chase's story in two charts: who is likely to win after every ball (the chasing side's chance, with the wickets
 * marked on it), and the rate they need against the rate they're scoring. Both are worked out by replaying the second
 * innings, so they're right after a corrected ball too. Nothing for a match with no chase yet.
 */
export function ChaseInsights({ match, state }: { match: Match; state: MatchState }) {
  const chase = state.innings[1];
  const target = chase?.target ?? null;
  const pts = useMemo(() => chaseTimeline(match, target), [match, target]);
  if (!chase || target === null || pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const final = Boolean(state.result);
  const chasing = chase.battingTeam.name;
  const defending = chase.bowlingTeam.name;
  const max = Math.max(1, chase.maxBalls);
  const overs = max / 6;
  const [cDef, cChase] = sideColors([defending, chasing]);

  const x = (W: number, balls: number) => AXIS_L + (Math.min(balls, max) / max) * (W - AXIS_L - AXIS_R);
  const yc = (c: number) => H - AXIS_B - c * (H - AXIS_B - AXIS_T);
  // Rates: no taller than a sensible ceiling, so one desperate last ball doesn't flatten the rest.
  const crrs = pts.map((p) => (p.crr ?? 0) * 6);
  const ceiling = Math.min(24, Math.max(8, Math.ceil(Math.max(...crrs) * 1.5)));
  const yr = (r: number) => H - AXIS_B - (Math.min(r, ceiling) / ceiling) * (H - AXIS_B - AXIS_T);
  const wicketsAt = pts.filter((p, i) => i > 0 && p.wickets > pts[i - 1].wickets);
  const xTicks = (W: number) => <SvgOvers overs={overs} x={(o) => x(W, o * 6)} />;

  // One sentence each, in cricket words.
  const peak = pts.reduce((a, p) => (p.chance > a.chance ? p : a), pts[0]);
  const low = pts.reduce((a, p) => (p.chance < a.chance ? p : a), pts[0]);
  const winTakeaway = !final
    ? `${last.chance >= 0.5 ? chasing : defending} ahead after ${oversText(last.balls)} overs.`
    : last.chance >= 0.5
      ? low.chance < 0.4
        ? `${chasing} came back from ${pct(low.chance)} after ${oversText(low.balls)} overs.`
        : `${chasing} in control almost all the way.`
      : peak.chance > 0.6
        ? `${chasing} were ${pct(peak.chance)} favourites after ${oversText(peak.balls)} overs.`
        : `${defending} on top all through the chase.`;
  const first = pts.find((p) => p.rrr !== null);
  const rateTakeaway =
    !final && last.rrr !== null
      ? `Needs ${(last.rrr * 6).toFixed(1)}, scoring ${((last.crr ?? 0) * 6).toFixed(1)}: ${last.rrr > (last.crr ?? 0) ? 'falling behind' : 'on track'}.`
      : first?.rrr != null
        ? `Needed ${(first.rrr * 6).toFixed(1)} an over, scored at ${((last.crr ?? 0) * 6).toFixed(1)}.`
        : `${chasing} scored at ${((last.crr ?? 0) * 6).toFixed(1)} an over.`;

  return (
    <>
      <ChartCard title="Win predictor" right={<Text style={styles.count}>{final ? 'Final' : `after ${oversText(last.balls)} ov`}</Text>} takeaway={winTakeaway}>
        <View style={styles.odds}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <CountUp value={last.chance * 100} format={(n) => `${Math.round(n)}%`} style={[styles.oddsValue, last.chance < 0.5 && { color: colors.faint }]} />
            <Text style={styles.oddsTeam} numberOfLines={1}>
              {chasing}
            </Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-end' }}>
            <CountUp value={(1 - last.chance) * 100} format={(n) => `${Math.round(n)}%`} style={[styles.oddsValue, last.chance >= 0.5 && { color: colors.faint }]} />
            <Text style={styles.oddsTeam} numberOfLines={1}>
              {defending}
            </Text>
          </View>
        </View>
        <Tug
          edge={last.chance}
          style={styles.split}
          leftStyle={{ backgroundColor: cChase }}
          rightStyle={{ backgroundColor: cDef }}
        />
        <View accessibilityLabel={`${chasing} ${pct(last.chance)}, ${defending} ${pct(1 - last.chance)}`} />
        <Plot>
          {(W) => (
            <Svg width={W} height={H}>
              <SvgGrid W={W} ticks={[0, 0.5, 1].map((c) => ({ y: yc(c), label: `${Math.round(c * 100)}%`, base: c === 0 }))} />
              {xTicks(W)}
              {/* Above the even line is the chasing side's, below it the defending side's, each a soft wash of its colour. */}
              <Path d={`${smoothPath(pts.map((p) => [x(W, p.balls), Math.min(yc(0.5), yc(p.chance))]))} L${x(W, last.balls)},${yc(0.5)} L${x(W, pts[0].balls)},${yc(0.5)} Z`} fill={cChase} opacity={0.18} />
              <Path d={`${smoothPath(pts.map((p) => [x(W, p.balls), Math.max(yc(0.5), yc(p.chance))]))} L${x(W, last.balls)},${yc(0.5)} L${x(W, pts[0].balls)},${yc(0.5)} Z`} fill={cDef} opacity={0.18} />
              <Line x1={AXIS_L} x2={W - AXIS_R} y1={yc(0.5)} y2={yc(0.5)} stroke={colors.text} strokeOpacity={0.4} strokeWidth={1} strokeDasharray="4 3" />
              <Path d={smoothPath(pts.map((p) => [x(W, p.balls), yc(p.chance)]))} fill="none" stroke={colors.text} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
              {wicketsAt.map((p, i) => (
                <Circle key={i} cx={x(W, p.balls)} cy={yc(p.chance)} r={3} fill={colors.danger} stroke={colors.surface} strokeWidth={1.5} />
              ))}
              <Circle cx={x(W, last.balls)} cy={yc(last.chance)} r={5} fill={last.chance >= 0.5 ? cChase : cDef} stroke={colors.surface} strokeWidth={2} />
            </Svg>
          )}
        </Plot>
        <Text style={styles.axisCaption}>{chasing}{/s$/i.test(chasing) ? '’' : '’s'} chance to win</Text>
      </ChartCard>

      <ChartCard title="Required rate" takeaway={rateTakeaway}>
        <Plot>
          {(W) => (
            <Svg width={W} height={H}>
              <SvgGrid W={W} ticks={[0, 0.5, 1].map((f) => ({ y: yr(ceiling * f), label: String(Math.round(ceiling * f)), base: f === 0 }))} />
              {xTicks(W)}
              {runs(pts, (p) => (p.rrr === null ? null : [x(W, p.balls), yr(p.rrr * 6)])).map((d, i) => (
                <Path key={`r${i}`} d={d} fill="none" stroke={colors.text} strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" strokeLinecap="round" />
              ))}
              {runs(pts, (p) => (p.crr === null ? null : [x(W, p.balls), yr(p.crr * 6)])).map((d, i) => (
                <Path key={`c${i}`} d={d} fill="none" stroke={cChase} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
              ))}
              {wicketsAt.map((p, i) => (
                <Circle key={i} cx={x(W, p.balls)} cy={yr((p.crr ?? p.rrr ?? 0) * 6)} r={3} fill={colors.danger} stroke={colors.surface} strokeWidth={1.5} />
              ))}
            </Svg>
          )}
        </Plot>
        <Legend
          items={[
            { color: colors.text, label: `Required${last.rrr !== null ? ` ${(last.rrr * 6).toFixed(1)}` : ''}`, dash: true },
            { color: cChase, label: `Scoring${last.crr !== null ? ` ${(last.crr * 6).toFixed(1)}` : ''}` },
            { color: colors.danger, label: 'Wicket' },
          ]}
        />
      </ChartCard>
    </>
  );
}

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : Math.min(n % 10, 4) % 4] ?? 'th'}`;

/** A colour at a share of its strength, for the second batter's part of a stand. */
const fade = (c: string, a: number) => (/^#[0-9a-f]{6}$/i.test(c) ? `${c}${Math.round(a * 255).toString(16).padStart(2, '0')}` : ink(a));

/**
 * Each partnership drawn as a bar in the batting side's colour: each batter's runs as their own part of it (the one
 * who stayed in keeps the strong shade), extras in grey, the bar as long as it is next to the best stand. The total
 * sits at the end; the best one is in gold, an unbroken one has a star.
 */
export function Partnerships({ match, s }: { match: Match; s: InningsState }) {
  const list = s.partnerships.filter((p) => p.runs || p.balls);
  if (!list.length) return null;
  const team = sideColors([s.battingTeam.name])[0];
  const onTeam = ownTeamTheme(s.battingTeam.name)?.onAccent ?? colors.bg;
  // Two shades, and a batter keeps theirs from one stand to the next: the one coming in takes the other.
  const sides = [team, fade(team, 0.5)];
  let held: Record<string, number> = {};
  const pairs = list.map((p) => {
    const ids = p.batters.filter((id): id is string => Boolean(id));
    const stays = ids.find((id) => held[id] !== undefined);
    const side = (id: string) => (stays === undefined ? ids.indexOf(id) : id === stays ? held[stays] : 1 - held[stays]);
    held = Object.fromEntries(ids.map((id) => [id, side(id)]));
    return ids.map((id) => ({ id, runs: p.by[id] ?? 0, side: side(id), color: sides[side(id)] })).sort((a, b) => a.side - b.side);
  });
  const best = list.reduce((a, p, i) => (p.runs > list[a].runs ? i : a), 0);
  const most = Math.max(1, list[best].runs);
  const bp = pairs[best];
  const first = (id: string) => playerName(match, id).trim().split(/\s+/)[0];
  const takeaway = list[best].runs > 0 && list.length > 1 ? `Best: ${list[best].runs} off ${list[best].balls} for the ${ordinal(best + 1)}, ${bp.map((x) => first(x.id)).join(' & ')}.` : undefined;
  return (
    <>
      <SectionLabel sub="runs together">Partnerships</SectionLabel>
      <Card style={{ gap: space.md, borderRadius: 24 }}>
        {list.map((p, i) => {
          const pair = pairs[i];
          const extras = Math.max(0, p.runs - pair.reduce((n, x) => n + x.runs, 0));
          const unbroken = i >= s.wickets;
          const isBest = i === best && p.runs > 0 && list.length > 1;
          const segs = [...pair.map((x) => ({ key: x.id, runs: x.runs, bg: x.color, fg: x.side === 0 ? onTeam : colors.text, label: String(x.runs) })), { key: 'extras', runs: extras, bg: ink(0.14), fg: colors.muted, label: `+${extras}` }].filter((x) => x.runs > 0);
          return (
            <View key={i} style={styles.pRow} accessibilityLabel={`${ordinal(i + 1)} wicket: ${p.runs} off ${p.balls} balls. ${pair.map((x) => `${playerName(match, x.id)} ${x.runs}`).join(', ')}${extras ? `, ${extras} extras` : ''}${unbroken ? ', unbroken' : ''}${isBest ? ', best stand' : ''}`}>
              <Text style={[styles.pWicket, isBest && { color: colors.gold }]}>{ordinal(i + 1)}</Text>
              <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                <View style={styles.pTrack}>
                  <Grow share={p.runs > 0 ? Math.max(0.3, p.runs / most) : 1} delay={150 + i * 90} style={styles.pSplit}>
                    {segs.length ? (
                      segs.map((x) => (
                        <View key={x.key} style={[styles.pSeg, { flex: x.runs, backgroundColor: x.bg }]}>
                          <Text style={[styles.pSegText, { color: x.fg }]} numberOfLines={1}>
                            {x.label}
                          </Text>
                        </View>
                      ))
                    ) : (
                      <View style={[styles.pSeg, { flex: 1, backgroundColor: ink(0.06) }]}>
                        <Text style={[styles.pSegText, { color: colors.faint }]}>0</Text>
                      </View>
                    )}
                  </Grow>
                </View>
                <Text style={styles.pNames} numberOfLines={1}>
                  {pair.map((x) => playerName(match, x.id)).join(' · ')}
                </Text>
              </View>
              <View style={styles.pEnd}>
                <Text style={[styles.pRuns, isBest && { color: colors.gold }]}>
                  {p.runs}
                  {unbroken ? '*' : ''}
                </Text>
                <Text style={styles.pBalls}>{p.balls}b</Text>
              </View>
            </View>
          );
        })}
        {takeaway ? <Takeaway text={takeaway} /> : null}
      </Card>
    </>
  );
}

const outcome = (d: InningsState['log'][number], match: Match) => {
  const b = d.ball;
  if (b.wicket && b.wicket.kind !== 'retired') return { text: `OUT! ${playerName(match, b.wicket.playerOut)}`, hot: 'wicket' as const };
  if (!b.extra && b.runs === 6) return { text: 'SIX', hot: 'six' as const };
  if (!b.extra && b.runs === 4) return { text: 'FOUR', hot: 'four' as const };
  const runs = b.runs ? `${b.runs} run${b.runs === 1 ? '' : 's'}` : '';
  if (b.extra === 'wide') return { text: ['wide', runs].filter(Boolean).join(' + '), hot: null };
  if (b.extra === 'noball') return { text: ['no ball', runs].filter(Boolean).join(' + '), hot: null };
  if (b.extra === 'bye') return { text: `${runs} bye${b.runs === 1 ? '' : 's'}`, hot: null };
  if (b.extra === 'legbye') return { text: `${runs} leg bye${b.runs === 1 ? '' : 's'}`, hot: null };
  return { text: runs || 'dot', hot: null };
};

/** A ball worth a line of its own: a wicket, a four or a six. */
const keyBall = (d: InningsState['log'][number]) => (d.ball.wicket && d.ball.wicket.kind !== 'retired') || (!d.ball.extra && (d.ball.runs === 4 || d.ball.runs === 6));

/**
 * The commentary as a timeline, newest over first, a few overs at a time: each over on the rail with its bowler, its
 * balls as chips and its runs, then only its key moments in words (wickets, fours, sixes). Tap an over for every ball.
 */
export function BallByBall({ match, s, initial = 3 }: { match: Match; s: InningsState; initial?: number }) {
  const [shown, setShown] = useState(initial);
  const [open, setOpen] = useState<number[]>([]);
  if (!s.log.length) return null;
  const byOver = new Map<number, InningsState['log']>();
  for (const d of s.log) {
    const o = Number(d.over.split('.')[0]);
    byOver.set(o, [...(byOver.get(o) ?? []), d]);
  }
  const overs = [...byOver.entries()].reverse();
  const toggle = (o: number) => setOpen((x) => (x.includes(o) ? x.filter((y) => y !== o) : [...x, o]));
  return (
    <>
      <SectionLabel right={<Text style={styles.count}>{oversText(s.legalBalls)} overs</Text>}>Ball by ball</SectionLabel>
      <Card style={{ paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: 24 }}>
        {overs.slice(0, shown).map(([o, balls], k) => {
          const total = balls.reduce((n, d) => n + d.total, 0);
          const wk = balls.filter((d) => d.ball.wicket && d.ball.wicket.kind !== 'retired').length;
          const all = open.includes(o);
          const lines = [...balls].reverse().filter((d) => all || keyBall(d));
          const isLast = k === Math.min(shown, overs.length) - 1;
          return (
            <View key={o} style={styles.over}>
              <View style={styles.rail}>
                <View style={[styles.railDot, wk > 0 && { backgroundColor: colors.dangerDim }]}>
                  <Text style={[styles.railNo, wk > 0 && { color: colors.danger }]}>{o + 1}</Text>
                </View>
                {!isLast && <View style={styles.railLine} />}
              </View>
              <View style={{ flex: 1, minWidth: 0, paddingBottom: isLast ? 0 : space.lg }}>
                <PressableScale
                  scaleTo={0.98}
                  onPress={() => toggle(o)}
                  accessibilityLabel={`Over ${o + 1}, ${playerName(match, balls[0].bowler)}: ${total} runs${wk ? `, ${wk} wicket${wk > 1 ? 's' : ''}` : ''}. ${all ? 'Hide' : 'Show'} every ball`}
                  accessibilityState={{ selected: all }}
                  style={{ gap: 8 }}
                >
                  <View style={styles.overHead}>
                    <Text style={styles.overBowler} numberOfLines={1}>
                      {playerName(match, balls[0].bowler)}
                    </Text>
                    <Text style={styles.overTotalNum}>
                      {total}
                      <Text style={[styles.overTotalLabel, wk > 0 && { color: colors.danger }]}>{wk > 0 ? ` · ${wk}W` : ' runs'}</Text>
                    </Text>
                  </View>
                  <View style={styles.overBalls}>
                    {(s.overs[o] ?? []).map((b, i) => (
                      <BallChip key={i} ball={b} size={26} />
                    ))}
                    <Icon name={all ? 'chevron-up' : 'chevron-down'} size={14} color={colors.faint} style={{ marginLeft: 'auto' }} />
                  </View>
                </PressableScale>
                {lines.length > 0 && (
                  <View style={styles.moments}>
                    {lines.map((d, i) => {
                      const out = outcome(d, match);
                      const tone = out.hot === 'wicket' ? colors.danger : out.hot === 'six' ? shotColors.six : out.hot === 'four' ? shotColors.four : null;
                      return (
                        <View key={i} style={styles.ball}>
                          <Text style={styles.ballNo}>{d.over}</Text>
                          {tone ? <View style={[styles.ballTick, { backgroundColor: tone }]} /> : null}
                          <Text style={[styles.ballText, !tone && { color: colors.faint }]} numberOfLines={1}>
                            {out.hot === 'wicket' ? '' : `${playerName(match, d.striker)} `}
                            <Text style={[styles.ballOutcome, tone ? { color: tone } : { color: colors.muted, ...font.medium }]}>{out.hot === 'wicket' ? out.text.replace('OUT! ', 'Out · ') : out.text.toLowerCase() === out.text ? out.text : out.text[0] + out.text.slice(1).toLowerCase()}</Text>
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </View>
          );
        })}
        {overs.length > shown && (
          <PressableScale onPress={() => setShown(shown + 5)} style={styles.more}>
            <Text style={styles.moreText}>Show earlier overs</Text>
          </PressableScale>
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  odds: { flexDirection: 'row', gap: space.md, paddingHorizontal: space.xs },
  oddsValue: { ...font.posterBlack, fontSize: 34, lineHeight: 38, ...type.num },
  oddsTeam: { color: colors.muted, fontSize: 12, ...font.semibold },
  split: { height: 8, borderRadius: 4, overflow: 'hidden', marginVertical: space.sm },
  axisCaption: { color: colors.faint, fontSize: 11, ...font.medium, textAlign: 'center', marginTop: 4, letterSpacing: 0.4 },
  pRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  pWicket: { width: 30, color: colors.faint, ...font.semibold, fontSize: 12, lineHeight: 22, ...type.num },
  pTrack: { height: 22 },
  pSplit: { flexDirection: 'row', gap: 2, height: 22, borderRadius: 11, overflow: 'hidden' },
  pSeg: { minWidth: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  pSegText: { ...font.bold, fontSize: 11, ...type.num },
  pNames: { color: colors.faint, fontSize: 12, ...font.medium },
  pEnd: { width: 44, alignItems: 'flex-end' },
  pRuns: { ...font.heavy, fontSize: 20, lineHeight: 22, letterSpacing: -0.4, color: colors.text, ...type.num },
  pBalls: { color: colors.faint, fontSize: 11, ...font.medium, ...type.num },
  count: { color: colors.faint, fontSize: 12, ...font.medium },
  over: { flexDirection: 'row', gap: space.md },
  rail: { width: 30, alignItems: 'center' },
  railDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.inset, alignItems: 'center', justifyContent: 'center' },
  railNo: { color: colors.text, fontSize: 13, ...font.bold, ...type.num },
  railLine: { flex: 1, width: 2, borderRadius: 1, backgroundColor: ink(0.08), marginTop: 4 },
  overHead: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, minHeight: 30, paddingTop: 4 },
  overBowler: { flex: 1, minWidth: 0, color: colors.text, fontSize: 15, ...font.semibold },
  overBalls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  overTotalNum: { color: colors.text, fontSize: 20, letterSpacing: -0.4, ...font.heavy, ...type.num },
  overTotalLabel: { color: colors.faint, fontSize: 12, letterSpacing: 0, ...font.semibold },
  moments: { gap: 6, marginTop: 10 },
  ball: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ballNo: { width: 26, color: colors.faint, fontSize: 12, ...font.medium, ...type.num },
  ballTick: { width: 3, height: 14, borderRadius: 2 },
  ballText: { flex: 1, color: colors.text, fontSize: 13, ...font.semibold },
  ballOutcome: { ...font.bold },
  more: { padding: space.md, alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border, borderRadius: radius.lg },
  moreText: { color: colors.accentInk, fontSize: 13, ...font.bold },
});
