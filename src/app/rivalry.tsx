import { Icon } from '../components/Icon.tsx';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BallChip, BigTitle, IconButton, MetaPill, PressableScale, Screen, SectionLabel, StatRow } from '../components/ui.tsx';
import { Flood, Glass, ScrollEdgeBar, GlassButton } from '../components/Glass.tsx';
import { GrowBar, Rise, useReducedMotion } from '../components/motion.tsx';
import { PlayerAvatar } from '../components/Avatar.tsx';
import { TeamCrest } from '../components/TeamCrest.tsx';
import { careerStats } from '../engine/stats.ts';
import { GrowStack } from '../components/HonoursBoard.tsx';
import { VsCoin } from '../components/FaceOff.tsx';
import { Columns, Page, useLayout } from '../components/layout.tsx';
import { matchups, rivalry, rivalryContext, verdict } from '../engine/records.ts';
import type { WicketKind } from '../engine/types.ts';
import { useMatches } from '../store/matches.tsx';
import { useSquad } from '../store/squad.ts';
import { plural } from '../engine/text.ts';
import { colors, font, hero, ink, ownTeamTheme, radius, space, type, pairTint } from '../theme.ts';

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const HOW: Record<WicketKind, string> = {
  bowled: 'Bowled',
  caught: 'Caught',
  lbw: 'LBW',
  runout: 'Run out',
  stumped: 'Stumped',
  hitwicket: 'Hit wicket',
  retired: 'Retired hurt',
  retiredout: 'Retired out',
};


/** A meeting's balls grouped by over: "Over 4  [chips]  7 runs". */
function overs(balls: { over: string; view: import('../engine/engine.ts').BallView; runs: number; out: boolean }[]) {
  const groups: { n: string; balls: typeof balls }[] = [];
  for (const b of balls) {
    const n = String((parseInt(b.over.split('.')[0] ?? '0', 10) || 0) + 1);
    const g = groups[groups.length - 1];
    if (g && g.n === n) g.balls.push(b);
    else groups.push({ n, balls: [b] });
  }
  return groups;
}

/** One player of the duel: their photo in a glass disc, their side's crest on its rim, what they do and their name. */
function Side({ name, team, role, onPress, label, wide }: { name: string; team?: string; role: 'Batter' | 'Bowler'; onPress: () => void; label: string; wide: boolean }) {
  const disc = wide ? 136 : 108;
  return (
    <PressableScale scaleTo={0.97} onPress={onPress} wrapStyle={{ flex: 1, minWidth: 0 }} style={styles.side} accessibilityLabel={label}>
      <View>
        <Glass tone="onColor" style={[styles.disc, { width: disc, height: disc, borderRadius: disc / 2 }]}>
          <PlayerAvatar name={name} size={disc - 16} />
        </Glass>
        {team && ownTeamTheme(team) && (
          <View style={styles.crestBadge}>
            <TeamCrest name={team} size={28} />
          </View>
        )}
      </View>
      <MetaPill onTint icon={role === 'Batter' ? 'cricket' : 'baseball'} label={role} />
      <Text style={[styles.sideName, wide && styles.sideNameWide]} numberOfLines={2}>
        {name}
      </Text>
    </PressableScale>
  );
}

/**
 * One side's usual strike rate (against everyone else) beside this duel's, as two bars: green when the gap is good for
 * the person the row is about, red when it isn't.
 */
function Compare({ icon, who, note, here, usual, goodWhenUp }: { icon: 'cricket' | 'baseball'; who: string; note: string; here: number; usual: number; goodWhenUp: boolean }) {
  const gap = Math.round(here - usual);
  const good = gap === 0 ? null : (gap > 0) === goodWhenUp;
  const tint = good === null ? colors.muted : good ? colors.accentInk : colors.danger;
  const most = Math.max(1, here, usual);
  return (
    <View style={styles.cmp} accessibilityLabel={`${who}: strike rate ${Math.round(usual)}. ${note}. In this duel ${Math.round(here)}, ${Math.abs(gap)} ${gap >= 0 ? 'higher' : 'lower'}.`}>
      <View style={styles.cmpTop}>
        <View style={styles.cmpIcon}>
          <Icon name={icon} size={17} color={colors.muted} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cmpWho} numberOfLines={2}>
            {who}
          </Text>
          <Text style={styles.rowSub} numberOfLines={1}>
            {note}
          </Text>
        </View>
        <View style={[styles.cmpGap, { backgroundColor: good === null ? colors.inset : good ? colors.accentDim : colors.dangerDim }]}>
          <Icon name={gap > 0 ? 'arrow-up' : gap < 0 ? 'arrow-down' : 'remove'} size={11} color={tint} />
          <Text style={[styles.cmpGapText, { color: tint }]}>{Math.abs(gap)} here</Text>
        </View>
      </View>
      <View style={styles.cmpBars}>
        {[
          ['Usually', usual, ink(0.25)],
          ['This duel', here, good === false ? colors.danger : colors.accent],
        ].map(([k, n, col]) => (
          <View key={k as string} style={styles.cmpBarRow}>
            <Text style={styles.cmpBarKey}>{k as string}</Text>
            <GrowBar share={(n as number) / most} trackStyle={styles.cmpTrack} style={[styles.cmpFill, { backgroundColor: col as string }]} />
            <Text style={styles.cmpBarValue}>{Math.round(n as number)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * The VS coin that flips the duel. So people learn it's a button, it turns over to show the swap arrows twice when
 * the page opens (held a moment each time), then settles back on VS. A tap spins it and flips the duel.
 */
function FlipCoin({ size, label, onPress }: { size: number; label: string; onPress: () => void }) {
  const still = useReducedMotion();
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const over = (to: number) => Animated.timing(turn, { toValue: to, duration: 420, easing: Easing.inOut(Easing.cubic), useNativeDriver: Platform.OS !== 'web' });
    const show = Animated.sequence([over(1), Animated.delay(1100), over(0)]);
    const hint = Animated.sequence([Animated.delay(800), show, Animated.delay(1400), show]);
    hint.start();
    return () => hint.stop();
  }, [still, turn]);
  const press = () => {
    if (!still) {
      turn.stopAnimation();
      turn.setValue(0);
      Animated.timing(turn, { toValue: 2, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start(() => turn.setValue(0));
    }
    onPress();
  };
  const front = turn.interpolate({ inputRange: [0, 1, 2], outputRange: ['0deg', '180deg', '360deg'] });
  const back = turn.interpolate({ inputRange: [0, 1, 2], outputRange: ['180deg', '360deg', '540deg'] });
  const face = { position: 'absolute' as const, top: 0, left: 0, width: size, height: size, backfaceVisibility: 'hidden' as const };
  return (
    <PressableScale scaleTo={0.88} hitSlop={10} onPress={press} accessibilityLabel={label} style={{ width: size, height: size }}>
      <Animated.View style={[face, { transform: [{ perspective: 400 }, { rotateY: front }] }]}>
        <VsCoin size={size} />
      </Animated.View>
      <Animated.View style={[face, styles.flipFace, { borderRadius: size / 2, transform: [{ perspective: 400 }, { rotateY: back }] }]}>
        <Icon name="swap-horizontal" size={size * 0.5} color={colors.onAccent} />
      </Animated.View>
    </PressableScale>
  );
}

export default function RivalryScreen() {
  const insets = useSafeAreaInsets();
  const { bat, bowl } = useLocalSearchParams<{ bat: string; bowl: string }>();
  const { matches } = useMatches();
  const { squad } = useSquad();
  const r = useMemo(() => (bat && bowl ? rivalry(matches, bat, bowl) : null), [matches, bat, bowl, squad]);
  const all = useMemo(() => matchups(matches), [matches, squad]);
  const ctx = useMemo(() => rivalryContext(all), [all]);
  const teamOf = useMemo(() => new Map(careerStats(matches).map((c) => [c.key, c.team])), [matches, squad]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/records'));
  const layout = useLayout();
  const { wide } = layout;
  const scrollY = useRef(new Animated.Value(0)).current;

  if (!r) {
    return (
      <Screen>
        <View style={styles.plainBar}>
          <IconButton icon="chevron-back" label="Back" onPress={back} />
        </View>
        {/* Never a dead end: with no pair (or a pair who haven't met), the most-played duels to pick from. */}
        <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: insets.bottom + space.xxl }}>
          <BigTitle title="Rivalries" sub={bat && bowl ? 'these two haven’t met' : 'bat v ball'} />
          <SectionLabel sub="most balls first">Duels</SectionLabel>
          <View style={styles.duels}>
            {[...all]
              .sort((x, y) => y.balls - x.balls)
              .slice(0, 15)
              .map((m, i) => (
                <PressableScale
                  key={m.id}
                  scaleTo={0.98}
                  onPress={() => router.setParams({ bat: m.batterKey, bowl: m.bowlerKey })}
                  accessibilityLabel={`${m.batter} against ${m.bowler}: ${m.runs} off ${m.balls}, out ${m.outs}`}
                >
                  {i > 0 && <View style={styles.duelHair} />}
                  <View style={styles.duel}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.duelNames} numberOfLines={1}>
                        {m.batter} <Text style={styles.duelV}>v</Text> {m.bowler}
                      </Text>
                      <Text style={styles.duelSub}>
                        {m.runs} off {m.balls} · out {m.outs}
                      </Text>
                    </View>
                    <Icon name="chevron-forward" size={16} color={colors.faint} />
                  </View>
                </PressableScale>
              ))}
          </View>
        </ScrollView>
      </Screen>
    );
  }

  const v = verdict(r, ctx);
  const sr = r.balls ? (r.runs * 100) / r.balls : 0;
  const avg = r.outs ? (r.runs / r.outs).toFixed(1) : '∞';
  const perOut = r.outs ? (r.balls / r.outs).toFixed(1) : '–';
  const parts = [
    { k: 'Dots', n: r.dots, c: colors.faint },
    { k: '1s, 2s, 3s', n: r.singles, c: colors.cyan },
    { k: 'Fours', n: r.fours, c: colors.accentInk },
    { k: 'Sixes', n: r.sixes, c: colors.accent },
    { k: 'Out', n: r.outs, c: colors.danger },
  ].filter((p) => p.n > 0);
  const first = (n: string) => n.split(' ')[0];
  const batTeam = teamOf.get(r.batterKey);
  const bowlTeam = teamOf.get(r.bowlerKey);

  const heroView = (
    <View style={styles.heroBare}>
      <View style={styles.topBar}>
        <GlassButton icon="chevron-back" label="Back" onPress={back} />
        <Text style={styles.topTitle}>Rivalry</Text>
        <View style={{ width: 44 }} />
      </View>
      <View style={styles.pills}>
        <MetaPill onTint icon="sword-cross" label="Bat v ball" />
        <MetaPill onTint icon="calendar-outline" label={`Met in ${r.matches} match${r.matches === 1 ? '' : 'es'}`} />
      </View>
      <View style={styles.faces}>
        <Side
          name={r.batter}
          team={batTeam}
          role="Batter"
          wide={wide}
          label={`${r.batter}, the batter`}
          onPress={() => router.push({ pathname: '/player/[key]', params: { key: r.batterKey } })}
        />
        <View style={styles.vsCol}>
          {r.reverse ? (
            <FlipCoin key={`${r.batterKey}>${r.bowlerKey}`} size={44} label={`Flip it: ${first(r.bowler)} batting to ${first(r.batter)}`} onPress={() => router.setParams({ bat: r.bowlerKey, bowl: r.batterKey })} />
          ) : (
            <VsCoin size={44} />
          )}
        </View>
        <Side
          name={r.bowler}
          team={bowlTeam}
          role="Bowler"
          wide={wide}
          label={`${r.bowler}, the bowler`}
          onPress={() => router.push({ pathname: '/player/[key]', params: { key: r.bowlerKey } })}
        />
      </View>
      {/* The one big number, each side's: the batter's runs on the left, the bowler's wickets on the right. */}
      <View style={styles.score} accessibilityLabel={`${r.runs} runs for ${r.outs} dismissals off ${r.balls} balls`}>
        <View style={{ flex: 1 }}>
          <Text style={styles.scoreNum}>{r.runs}</Text>
          <Text style={styles.scoreKey}>runs off {r.balls} balls</Text>
        </View>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <Text style={[styles.scoreNum, !r.outs && styles.scoreDim]}>{r.outs}</Text>
          <Text style={[styles.scoreKey, { textAlign: 'right' }]}>{r.outs === 1 ? 'time out' : 'times out'}</Text>
        </View>
      </View>
      {/* Who's on top, drawn: the batter's share from the left, the bowler's from the right. */}
      <View accessibilityLabel={`${v.title}. ${v.line}`} style={{ gap: space.md }}>
        <View style={styles.tug}>
          <View style={[styles.tugBat, { flex: Math.max(0.02, v.edge) }]} />
          <View style={[styles.tugBowl, { flex: Math.max(0.02, 1 - v.edge) }]} />
        </View>
        <View style={styles.verdictRow}>
          <Glass tone="onColor" style={styles.verdict}>
            <Icon name={v.side === 'batter' ? 'trending-up' : v.side === 'bowler' ? 'flash' : 'git-compare-outline'} size={15} color="#FFFFFF" />
            <Text style={styles.verdictTitle}>{v.title}</Text>
          </Glass>
        </View>
        <Text style={styles.verdictLine}>{v.line}</Text>
      </View>
      <Glass tone="onColor" style={styles.heroGlass}>
        <StatRow
          onTint
          size={22}
          items={[
            { value: String(Math.round(sr)), label: 'Strike rate' },
            { value: String(r.fours), label: 'Fours' },
            { value: String(r.sixes), label: 'Sixes' },
          ]}
        />
      </Glass>
    </View>
  );

  const numbers = [
    { k: 'Dismissals', v: String(r.outs), sub: r.outs ? `One every ${Number(perOut).toFixed(0)} balls` : 'Never out', c: r.outs ? colors.danger : colors.text, icon: 'close-circle' as const, ic: colors.danger },
    { k: 'Average', v: avg, sub: 'Runs a dismissal', c: colors.text, icon: 'calculator' as const, ic: colors.gold },
    { k: 'Dot balls', v: `${Math.round((r.dots / Math.max(1, r.balls)) * 100)}%`, sub: `${r.dots} of ${r.balls} balls`, c: colors.text, icon: 'ellipse' as const, ic: colors.muted },
    { k: 'Boundaries', v: String(r.fours + r.sixes), sub: `${plural(r.fours, 'four')} · ${plural(r.sixes, 'six', 'sixes')}`, c: colors.text, icon: 'flash' as const, ic: colors.accentInk },
  ];

  const left = (
    <View>
      <SectionLabel flush={wide} sub="at a glance">
        The duel
      </SectionLabel>
      <View style={styles.bento}>
        {[numbers.slice(0, 2), numbers.slice(2)].map((row, ri) => (
          <View key={ri} style={styles.bentoRow}>
            {row.map((n) => (
              <View key={n.k} style={styles.tile} accessibilityLabel={`${n.k}: ${n.v}. ${n.sub}`}>
                <View style={styles.tileHead}>
                  <Icon name={n.icon} size={15} color={n.ic} />
                  <Text style={styles.tileLabel}>{n.k}</Text>
                </View>
                <Text style={[styles.tileBig, { color: n.c }]} numberOfLines={1} adjustsFontSizeToFit>
                  {n.v}
                </Text>
                <Text style={styles.tileFoot} numberOfLines={1}>
                  {n.sub}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
      {(v.batterUsual || v.bowlerUsual) && (
        <>
          <SectionLabel>Against everyone else</SectionLabel>
          <View style={styles.group}>
            <View style={styles.cmpHead}>
              <View>
                <Text style={styles.tileLabel}>Strike rate in this duel</Text>
                <Text style={styles.cmpHere}>{Math.round(sr)}</Text>
              </View>
              <Text style={styles.cmpHeadSub}>{r.outs ? `Out every ${Number(perOut).toFixed(0)} balls` : 'Never out'}</Text>
            </View>
            {v.batterUsual && (
              <>
                <View style={styles.hair} />
                <Compare
                  icon="cricket"
                  who={`${first(r.batter)} against others`}
                  note={v.batterUsual.perOut ? `Out every ${v.batterUsual.perOut.toFixed(0)} balls` : 'Never out'}
                  usual={v.batterUsual.sr}
                  here={sr}
                  goodWhenUp
                />
              </>
            )}
            {v.bowlerUsual && (
              <>
                <View style={styles.hair} />
                <Compare
                  icon="baseball"
                  who={`Batters against ${first(r.bowler)}`}
                  note={v.bowlerUsual.perOut ? `A wicket every ${v.bowlerUsual.perOut.toFixed(0)} balls` : 'No wickets yet'}
                  usual={v.bowlerUsual.sr}
                  here={sr}
                  goodWhenUp={false}
                />
              </>
            )}
          </View>
        </>
      )}
    </View>
  );

  const right = (
    <View>
      <SectionLabel sub={`${r.balls} balls`}>Every ball, added up</SectionLabel>
      <View style={[styles.group, { padding: space.lg, gap: space.md }]}>
        <GrowStack parts={parts} />
        <View style={styles.legend}>
          {parts.map((p) => (
            <View key={p.k} style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: p.c }]} />
              <Text style={styles.legendText}>
                {p.k} <Text style={styles.legendStrong}>{p.n}</Text>
              </Text>
            </View>
          ))}
        </View>
        {r.noBalls > 0 && <Text style={styles.note}>Includes {r.noBalls} no-ball{r.noBalls === 1 ? '' : 's'}; wides aren’t counted as balls faced.</Text>}
      </View>

      {r.dismissals.length > 0 && (
        <>
          <SectionLabel sub={plural(r.dismissals.length, 'time')}>How {first(r.batter)} fell</SectionLabel>
          <View style={styles.group}>
            {r.dismissals.map((d, i) => (
              <View key={i}>
                {i > 0 && <View style={[styles.hair, { marginLeft: 72 }]} />}
                <PressableScale scaleTo={0.98} onPress={() => router.push({ pathname: '/match/[id]/scorecard', params: { id: d.matchId } })} style={styles.groupRow}>
                  <View style={styles.outIcon}>
                    <Icon name="close" size={18} color={colors.danger} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>
                      {HOW[d.kind]}
                      {d.fielder ? ` by ${d.fielder}` : ''}
                    </Text>
                    <Text style={styles.rowSub}>
                      {day(d.date)} · ball {d.over}
                    </Text>
                  </View>
                  <Icon name="chevron-forward" size={16} color={colors.faint} />
                </PressableScale>
              </View>
            ))}
          </View>
        </>
      )}

      <SectionLabel sub="ball by ball">Every meeting</SectionLabel>
      <View style={{ gap: space.sm }}>
        {r.meetings.map((m, mi) => (
          <Rise key={m.matchId} index={mi} step={70}>
            <PressableScale scaleTo={0.98} onPress={() => router.push({ pathname: '/match/[id]/scorecard', params: { id: m.matchId } })} style={styles.meeting} accessibilityLabel={`${m.title}, ${day(m.date)}: ${m.runs} off ${m.faced}`}>
              <View style={styles.meetingTop}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {m.title}
                  </Text>
                  <Text style={styles.rowSub}>{day(m.date)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.meetingScore}>
                    {m.runs}
                    <Text style={styles.meetingBalls}> ({m.faced})</Text>
                  </Text>
                  <Text style={[styles.meetingOut, m.out && { color: colors.danger }]}>{m.out ? HOW[m.out] : 'Not out'}</Text>
                </View>
              </View>
              <View style={styles.rule} />
              {overs(m.balls).map((g) => (
                <View key={g.n} style={styles.overLine}>
                  <Text style={styles.overLabel}>Over {g.n}</Text>
                  <View style={[styles.chips, { flex: 1 }]}>
                    {g.balls.map((b, j) => (
                      <BallChip key={j} ball={b.view} size={28} animate />
                    ))}
                  </View>
                  <Text style={styles.overRuns}>{g.balls.reduce((n, b) => n + b.runs, 0)}</Text>
                </View>
              ))}
            </PressableScale>
          </Rise>
        ))}
      </View>
    </View>
  );

  return (
    <Screen style={{ paddingTop: 0 }}>
      <Animated.ScrollView
        contentContainerStyle={{ paddingHorizontal: wide ? layout.gutter : space.lg, paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.xxl }}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: Platform.OS !== 'web' })}
      >
        <Flood motif="leheriya" tint={pairTint(batTeam ?? '', bowlTeam ?? '')} height={insets.top + (wide ? 760 : 820)} />
        <Page>
          {heroView}
          {/* A tablet or laptop: the duel and its numbers on the left, every ball and every meeting on the right. */}
          <Columns weights={[1, 1]} gap={wide ? space.lg : 0}>
            {left}
            {right}
          </Columns>
        </Page>
      </Animated.ScrollView>
      <ScrollEdgeBar y={scrollY} from={360} title={`${first(r.batter)} v ${first(r.bowler)}`} left={<IconButton icon="chevron-back" label="Back" onPress={back} />} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  plainBar: { flexDirection: 'row', paddingHorizontal: space.lg, paddingVertical: space.sm },
  lead: { color: colors.muted, fontSize: 15, ...font.medium },

  // The face-off on the flood: white type on the two sides' colours.
  heroBare: { gap: space.xl, paddingBottom: space.sm },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topTitle: { color: '#FFFFFF', fontSize: 17, ...font.semibold },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  faces: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  side: { alignItems: 'center', gap: space.sm },
  disc: { alignItems: 'center', justifyContent: 'center' },
  crestBadge: { position: 'absolute', right: 0, bottom: 0 },
  sideName: { color: '#FFFFFF', fontSize: 19, lineHeight: 23, ...font.heavy, letterSpacing: -0.3, textAlign: 'center' },
  sideNameWide: { fontSize: 26, lineHeight: 30, letterSpacing: -0.6 },
  vsCol: { alignItems: 'center', paddingTop: 34 },
  flipFace: { alignItems: 'center', justifyContent: 'center', backgroundColor: hero.gold },
  score: { flexDirection: 'row', alignItems: 'flex-end', marginTop: -space.sm },
  scoreNum: { color: '#FFFFFF', fontSize: 96, lineHeight: 100, ...font.heavy, letterSpacing: -4, ...type.num },
  scoreDim: { color: 'rgba(255,255,255,0.45)' },
  scoreKey: { color: 'rgba(255,255,255,0.8)', fontSize: 13, ...font.semibold, marginTop: -4 },
  tug: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 3 },
  tugBat: { backgroundColor: '#FFFFFF', borderRadius: 4 },
  tugBowl: { backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 4 },
  verdictRow: { flexDirection: 'row', justifyContent: 'center' },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: space.lg, height: 36, borderRadius: 18 },
  verdictTitle: { color: '#FFFFFF', fontSize: 17, ...font.bold },
  verdictLine: { color: 'rgba(255,255,255,0.85)', fontSize: 15, ...font.medium, lineHeight: 21, textAlign: 'center', paddingHorizontal: space.sm },
  heroGlass: { borderRadius: 22, padding: space.lg },

  // Bento tiles, as on Home.
  bento: { gap: space.sm },
  bentoRow: { flexDirection: 'row', gap: space.sm },
  tile: { flex: 1, minWidth: 0, backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: 4 },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileLabel: { color: colors.muted, fontSize: 13, ...font.semibold },
  tileBig: { color: colors.text, fontSize: 36, lineHeight: 42, ...font.heavy, letterSpacing: -1.2, ...type.num },
  tileFoot: { color: colors.faint, fontSize: 13, ...font.medium },

  // Grouped lists: rows in one card, a hairline between them.
  group: { backgroundColor: colors.surface, borderRadius: 22, overflow: 'hidden' },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 64 },
  hair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: space.lg },
  rowTitle: { color: colors.text, fontSize: 17, ...font.semibold },
  rowSub: { color: colors.muted, fontSize: 13, ...font.regular, marginTop: 1 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },

  cmpHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md, padding: space.lg },
  cmpHere: { ...font.heavy, fontSize: 44, lineHeight: 50, letterSpacing: -1.6, color: colors.text, ...type.num },
  cmpHeadSub: { color: colors.muted, fontSize: 13, ...font.medium, paddingBottom: 8 },
  cmp: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.md },
  cmpTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  cmpIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.inset },
  cmpWho: { color: colors.text, fontSize: 17, ...font.semibold },
  cmpGap: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 24, paddingHorizontal: 10, borderRadius: radius.pill },
  cmpGapText: { fontSize: 13, ...font.bold, ...type.num },
  cmpBars: { gap: 6 },
  cmpBarRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  cmpBarKey: { width: 72, color: colors.muted, fontSize: 13, ...font.medium },
  cmpTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: ink(0.06), overflow: 'hidden' },
  cmpFill: { height: 8, borderRadius: 4 },
  cmpBarValue: { width: 36, textAlign: 'right', color: colors.text, fontSize: 15, ...font.bold, ...type.num },

  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  legendText: { color: colors.muted, fontSize: 13, ...font.medium },
  legendStrong: { color: colors.text, ...font.bold },
  note: { color: colors.faint, fontSize: 13, ...font.regular, lineHeight: 18 },
  outIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.dangerDim, alignItems: 'center', justifyContent: 'center' },
  meeting: { backgroundColor: colors.surface, borderRadius: 22, padding: space.lg, gap: space.sm },
  meetingTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  meetingScore: { ...font.heavy, fontSize: 24, lineHeight: 28, letterSpacing: -0.6, color: colors.text, ...type.num },
  meetingBalls: { ...font.semibold, fontSize: 15, color: colors.faint },
  meetingOut: { color: colors.muted, fontSize: 13, ...font.semibold },
  overLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  overLabel: { width: 52, color: colors.faint, fontSize: 13, ...font.medium },
  overRuns: { width: 28, textAlign: 'right', color: colors.text, fontSize: 15, ...font.bold, ...type.num },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  duels: { backgroundColor: colors.surface, borderRadius: 22, overflow: 'hidden' },
  duel: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.sm },
  duelHair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: space.lg },
  duelNames: { color: colors.text, fontSize: 17, ...font.semibold },
  duelV: { color: colors.muted, ...font.regular },
  duelSub: { color: colors.muted, fontSize: 13, marginTop: 2, fontVariant: ['tabular-nums'] },
});
