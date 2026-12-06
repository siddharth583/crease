import { Icon } from '../components/Icon.tsx';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BallChip, BigTitle, IconButton, MetaPill, PressableScale, Screen, SectionLabel, StatRow } from '../components/ui.tsx';
import { AFTER_FLOOD, Flood, Glass, ScrollEdgeBar, GlassButton, useFloodEdge, FloodZone, HeroCard } from '../components/Glass.tsx';
import { CountUp, PopIn, Rise, useReducedMotion } from '../components/motion.tsx';
import { Avatar, PlayerFigure } from '../components/Avatar.tsx';
import { photoFor } from '../engine/photos.ts';
import { usePhotos } from '../store/sync.tsx';
import { TeamCrest } from '../components/TeamCrest.tsx';
import { careerStats } from '../engine/stats.ts';
import { VsCoin } from '../components/FaceOff.tsx';
import { Columns, Page, useLayout } from '../components/layout.tsx';
import { matchups, rivalry, rivalryContext, verdict } from '../engine/records.ts';
import type { WicketKind } from '../engine/types.ts';
import { useMatches } from '../store/matches.tsx';
import { useSquad } from '../store/squad.ts';
import { plural } from '../engine/text.ts';
import { ballColors, colors, font, hero, ownTeamTheme, radius, space, type, FIELD } from '../theme.ts';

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

/**
 * One player of the duel, as a broadcast face-off has them: standing free when they have a cut-out, else their photo in
 * a glass disc, their side's crest on its rim; under it what they do, their first name big and the rest small. The one
 * on top wears a white ring.
 */
function Side({ name, team, role, onPress, label, wide, ahead, align }: { name: string; team?: string; role: 'Batter' | 'Bowler'; onPress: () => void; label: string; wide: boolean; ahead: boolean; align: 'left' | 'right' }) {
  const photos = usePhotos();
  const photo = photoFor(photos, name);
  const disc = wide ? 148 : 116;
  const [firstName, ...rest] = name.split(' ');
  const end = align === 'right';
  return (
    <PressableScale scaleTo={0.97} onPress={onPress} wrapStyle={{ flex: 1, minWidth: 0 }} style={[styles.side, end && { alignItems: 'flex-end' }]} accessibilityLabel={label}>
      <View>
        <PlayerFigure
          photo={photo}
          width={disc}
          height={disc + 24}
          fallback={
            <Glass tone="onColor" style={[styles.disc, { width: disc, height: disc, borderRadius: disc / 2 }, ahead && styles.discAhead]}>
              <Avatar photo={photo} name={name} size={disc - 16} />
            </Glass>
          }
        />
        {team && ownTeamTheme(team) && (
          <View style={[styles.crestBadge, end ? { left: 0 } : { right: 0 }]}>
            <TeamCrest name={team} size={30} />
          </View>
        )}
      </View>
      <View style={[styles.role, end && { flexDirection: 'row-reverse' }]}>
        <Icon name={role === 'Batter' ? 'cricket' : 'baseball'} size={12} color="rgba(255,255,255,0.75)" />
        <Text style={styles.roleText}>{role.toUpperCase()}</Text>
      </View>
      <View style={end && { alignItems: 'flex-end' }}>
        <Text style={[styles.sideName, wide && styles.sideNameWide, end && { textAlign: 'right' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {firstName}
        </Text>
        {rest.length > 0 && (
          <Text style={[styles.sideRest, end && { textAlign: 'right' }]} numberOfLines={1}>
            {rest.join(' ')}
          </Text>
        )}
      </View>
    </PressableScale>
  );
}

/**
 * The balls of the duel as the scorer would chip them: a dot, a run, a four, a six, a wicket, each in its own chip
 * shape (the same as a ball in the over), with how many of each big beneath. Counted, not drawn as a bar.
 */
function Ledger({ parts }: { parts: { k: string; tone: keyof typeof ballColors; mark: string; n: number }[] }) {
  return (
    <View style={styles.ledger}>
      {parts.map((p, i) => {
        const c = ballColors[p.tone];
        return (
          <PopIn key={p.k} delay={i * 60} style={styles.ledgerCell}>
            <View
              style={[
                styles.token,
                { backgroundColor: c.bg },
                c.border ? { borderWidth: 2, borderColor: c.border, borderStyle: c.dashed ? 'dashed' : 'solid' } : null,
              ]}
            >
              <Text style={[styles.tokenText, { color: c.fg }]}>{p.mark}</Text>
            </View>
            <Text style={styles.ledgerNum}>{p.n}</Text>
            <Text style={styles.ledgerKey} numberOfLines={1}>
              {p.k}
            </Text>
          </PopIn>
        );
      })}
    </View>
  );
}

/**
 * One side's usual strike rate against everyone else, then this duel's, as two numbers with an arrow between: the
 * usual faint, this duel's bold, and the gap in a chip, green when it's good for the person the card is about, red
 * when it isn't.
 */
function Usual({ icon, who, note, here, usual, goodWhenUp }: { icon: 'cricket' | 'baseball'; who: string; note: string; here: number; usual: number; goodWhenUp: boolean }) {
  const gap = Math.round(here - usual);
  const good = gap === 0 ? null : (gap > 0) === goodWhenUp;
  const tint = good === null ? colors.muted : good ? colors.accentInk : colors.danger;
  return (
    <View style={styles.usual} accessibilityLabel={`${who}: usually a strike rate of ${Math.round(usual)}. ${note}. In this duel ${Math.round(here)}, ${Math.abs(gap)} ${gap >= 0 ? 'higher' : 'lower'}.`}>
      <View style={styles.usualHead}>
        <Icon name={icon} size={15} color={colors.muted} />
        <Text style={styles.tileLabel} numberOfLines={1}>
          {who}
        </Text>
      </View>
      <View style={styles.usualNums}>
        <View>
          <Text style={styles.usualThen}>{Math.round(usual)}</Text>
          <Text style={styles.tileFoot}>usually</Text>
        </View>
        <Icon name="arrow-forward" size={18} color={colors.faint} />
        <View>
          <Text style={styles.usualNow}>{Math.round(here)}</Text>
          <Text style={styles.tileFoot}>here</Text>
        </View>
      </View>
      <View style={[styles.cmpGap, { backgroundColor: good === null ? colors.inset : good ? colors.accentDim : colors.dangerDim }]}>
        <Icon name={gap > 0 ? 'arrow-up' : gap < 0 ? 'arrow-down' : 'remove'} size={11} color={tint} />
        <Text style={[styles.cmpGapText, { color: tint }]}>{gap === 0 ? 'Same' : `${Math.abs(gap)} ${gap > 0 ? 'quicker' : 'slower'}`}</Text>
      </View>
      <Text style={styles.tileFoot} numberOfLines={2}>
        {note}
      </Text>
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
  const edge = useFloodEdge(insets.top + 760);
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
  const avg = r.outs ? (r.runs / r.outs).toFixed(1) : '–';
  const perOut = r.outs ? Math.round(r.balls / r.outs) : 0;
  const boundaries = r.fours + r.sixes;
  const first = (n: string) => n.split(' ')[0];
  const batTeam = teamOf.get(r.batterKey);
  const bowlTeam = teamOf.get(r.bowlerKey);
  const dotPct = Math.round((r.dots / Math.max(1, r.balls)) * 100);
  const parts = (
    [
      { k: 'Dots', tone: 'dot', mark: '•', n: r.dots },
      { k: '1s 2s 3s', tone: 'run', mark: '1', n: r.singles },
      { k: 'Fours', tone: 'four', mark: '4', n: r.fours },
      { k: 'Sixes', tone: 'six', mark: '6', n: r.sixes },
      { k: 'Out', tone: 'wicket', mark: 'W', n: r.outs },
    ] as const
  ).filter((p) => p.n > 0);
  // Every meeting is between the same two sides more often than not: then say it once, not on every card.
  const titles = new Set(r.meetings.map((m) => m.title));
  const oneTitle = titles.size === 1 ? [...titles][0] : null;

  const heroView = (
    <View style={styles.heroBare}>
      <View style={styles.topBar}>
        <GlassButton icon="chevron-back" label="Back" onPress={back} />
        <MetaPill onTint icon="calendar-outline" label={`${r.matches} match${r.matches === 1 ? '' : 'es'}`} />
      </View>
      <View style={styles.faces}>
        <Side
          name={r.batter}
          team={batTeam}
          role="Batter"
          wide={wide}
          align="left"
          ahead={v.side === 'batter'}
          label={`${r.batter}, the batter`}
          onPress={() => router.push({ pathname: '/player/[key]', params: { key: r.batterKey } })}
        />
        <View style={styles.vsCol}>
          {r.reverse ? (
            <FlipCoin key={`${r.batterKey}>${r.bowlerKey}`} size={48} label={`Flip it: ${first(r.bowler)} batting to ${first(r.batter)}`} onPress={() => router.setParams({ bat: r.bowlerKey, bowl: r.batterKey })} />
          ) : (
            <VsCoin size={48} />
          )}
        </View>
        <Side
          name={r.bowler}
          team={bowlTeam}
          role="Bowler"
          wide={wide}
          align="right"
          ahead={v.side === 'bowler'}
          label={`${r.bowler}, the bowler`}
          onPress={() => router.push({ pathname: '/player/[key]', params: { key: r.bowlerKey } })}
        />
      </View>
      {/* The duel as one score, the way a scoreboard has it: runs for wickets, off the balls bowled. */}
      <View style={styles.score} accessibilityLabel={`${r.runs} runs for ${r.outs} dismissals off ${r.balls} balls`}>
        <View style={styles.scoreLine}>
          <CountUp value={r.runs} style={[styles.scoreNum, wide && styles.scoreNumWide]} />
          <Text style={[styles.scoreNum, wide && styles.scoreNumWide, styles.scoreDim]}>/{r.outs}</Text>
        </View>
        <Text style={styles.scoreKey}>off {r.balls} balls</Text>
      </View>
      {/* Who's on top: the verdict, pointing to the one ahead. */}
      <View accessibilityLabel={`${v.title}. ${v.line}`} style={{ gap: space.sm, alignItems: 'center' }}>
        <Glass tone="onColor" style={styles.verdict}>
          {v.side === 'batter' && <Icon name="chevron-back" size={16} color="#FFFFFF" />}
          <Text style={styles.verdictTitle}>{v.title}</Text>
          {v.side === 'bowler' && <Icon name="chevron-forward" size={16} color="#FFFFFF" />}
        </Glass>
        <Text style={styles.verdictLine}>{v.line}</Text>
      </View>
      <HeroCard style={styles.heroGlass}>
        <StatRow
          size={22}
          items={[
            { value: String(Math.round(sr)), label: 'Strike rate' },
            { value: avg, label: 'Average' },
            { value: `${dotPct}%`, label: 'Dot balls' },
          ]}
        />
      </HeroCard>
    </View>
  );

  const left = (
    <View>
      <SectionLabel flush sub={`${r.balls} balls`}>
        Every ball
      </SectionLabel>
      <View style={[styles.group, { padding: space.lg, gap: space.md }]}>
        <Ledger parts={[...parts]} />
        {r.noBalls > 0 && <Text style={styles.note}>Includes {plural(r.noBalls, 'no ball')}. Wides aren’t balls faced.</Text>}
      </View>
      <View style={[styles.bentoRow, { marginTop: space.sm }]}>
        <View style={styles.tile} accessibilityLabel={`Boundaries: ${boundaries}`}>
          <View style={styles.tileHead}>
            <Icon name="flash" size={15} color={colors.accentInk} />
            <Text style={styles.tileLabel}>Boundaries</Text>
          </View>
          <Text style={styles.tileBig}>{boundaries}</Text>
          <Text style={styles.tileFoot} numberOfLines={1}>
            {boundaries ? `One every ${Math.round(r.balls / boundaries)} balls` : 'None yet'}
          </Text>
        </View>
        <View style={styles.tile} accessibilityLabel={`Dismissals: ${r.outs}`}>
          <View style={styles.tileHead}>
            <Icon name="close-circle" size={15} color={r.outs ? colors.danger : colors.muted} />
            <Text style={styles.tileLabel}>Dismissals</Text>
          </View>
          <Text style={styles.tileBig}>{r.outs}</Text>
          <Text style={styles.tileFoot} numberOfLines={1}>
            {r.outs ? `One every ${perOut} balls` : 'Never out'}
          </Text>
        </View>
      </View>
      {(v.batterUsual || v.bowlerUsual) && (
        <>
          <SectionLabel sub="v others">Strike rate</SectionLabel>
          <View style={styles.bentoRow}>
            {v.batterUsual && (
              <Usual
                icon="cricket"
                who={first(r.batter)}
                note={v.batterUsual.perOut ? `Out every ${v.batterUsual.perOut.toFixed(0)} balls to others` : 'Never out to others'}
                usual={v.batterUsual.sr}
                here={sr}
                goodWhenUp
              />
            )}
            {v.bowlerUsual && (
              <Usual
                icon="baseball"
                who={`Off ${first(r.bowler)}`}
                note={v.bowlerUsual.perOut ? `Takes one every ${v.bowlerUsual.perOut.toFixed(0)} balls` : 'No wickets yet'}
                usual={v.bowlerUsual.sr}
                here={sr}
                goodWhenUp={false}
              />
            )}
          </View>
        </>
      )}
      {r.dismissals.length > 0 && (
        <>
          <SectionLabel sub={plural(r.dismissals.length, 'time')}>How {first(r.batter)} fell</SectionLabel>
          <View style={styles.group}>
            {r.dismissals.map((d, i) => (
              <View key={i}>
                {i > 0 && <View style={[styles.hair, { marginLeft: 72 }]} />}
                <PressableScale scaleTo={0.98} onPress={() => router.push({ pathname: '/match/[id]/scorecard', params: { id: d.matchId } })} style={styles.groupRow}>
                  <View style={styles.outIcon}>
                    <Text style={styles.outW}>W</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>
                      {HOW[d.kind]}
                      {d.fielder ? ` · ${d.fielder}` : ''}
                    </Text>
                    <Text style={styles.rowSub}>
                      {day(d.date)} · over {d.over}
                    </Text>
                  </View>
                  <Icon name="chevron-forward" size={16} color={colors.faint} />
                </PressableScale>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );

  // Each meeting as its own card: the day and the score big, out or not, then the balls over by over, the over's
  // number on the left of its chips.
  const right = (
    <View>
      <SectionLabel sub={String(r.meetings.length)}>Meetings</SectionLabel>
      <View style={{ gap: space.sm }}>
        {r.meetings.map((m, mi) => (
          <Rise key={m.matchId} index={mi} step={70}>
            <PressableScale scaleTo={0.98} onPress={() => router.push({ pathname: '/match/[id]/scorecard', params: { id: m.matchId } })} style={styles.meeting} accessibilityLabel={`${m.title}, ${day(m.date)}: ${m.runs} off ${m.faced}, ${m.out ? HOW[m.out] : 'not out'}`}>
              <View style={styles.meetingTop}>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Text style={styles.meetingDay}>{day(m.date)}</Text>
                  {!oneTitle && (
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {m.title}
                    </Text>
                  )}
                  <View style={[styles.outPill, m.out ? { backgroundColor: colors.dangerDim } : null]}>
                    <Text style={[styles.outPillText, m.out ? { color: colors.danger } : null]}>{m.out ? HOW[m.out] : 'Not out'}</Text>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.meetingScore}>{m.runs}</Text>
                  <Text style={styles.meetingBalls}>{plural(m.faced, 'ball')}</Text>
                </View>
              </View>
              <View style={styles.overs}>
                {overs(m.balls).map((g) => (
                  <View key={g.n} style={styles.overLine}>
                    <Text style={styles.overLabel}>{g.n}</Text>
                    <View style={[styles.chips, { flex: 1 }]}>
                      {g.balls.map((b, j) => (
                        <BallChip key={j} ball={b.view} size={28} animate />
                      ))}
                    </View>
                    <Text style={styles.overRuns}>{g.balls.reduce((n, b) => n + b.runs, 0)}</Text>
                  </View>
                ))}
              </View>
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
        <Flood motif="duel" tint={FIELD} height={edge.height} fade={edge.fade} />
        {/* The face-off is measured on its own, outside the page's centring, so the flood ends just under it. */}
        <FloodZone tint={FIELD} onLayout={edge.onLayout}>
          <Page>{heroView}</Page>
        </FloodZone>
        <Page style={{ marginTop: AFTER_FLOOD }}>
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

  // The face-off on the flood: white type on the pitch green.
  heroBare: { gap: space.xl, paddingBottom: space.sm },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  faces: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  side: { alignItems: 'flex-start', gap: space.sm },
  disc: { alignItems: 'center', justifyContent: 'center' },
  discAhead: { borderWidth: 3, borderColor: '#FFFFFF' },
  crestBadge: { position: 'absolute', bottom: 0 },
  role: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  roleText: { color: 'rgba(255,255,255,0.75)', fontSize: 11, letterSpacing: 1.2, ...font.bold },
  sideName: { color: '#FFFFFF', fontSize: 28, lineHeight: 31, ...font.heavy, letterSpacing: -0.8 },
  sideNameWide: { fontSize: 38, lineHeight: 42, letterSpacing: -1.2 },
  sideRest: { color: 'rgba(255,255,255,0.7)', fontSize: 15, ...font.semibold },
  vsCol: { alignItems: 'center', paddingTop: 36 },
  flipFace: { alignItems: 'center', justifyContent: 'center', backgroundColor: hero.gold },
  score: { alignItems: 'center' },
  scoreLine: { flexDirection: 'row', alignItems: 'baseline' },
  scoreNum: { color: '#FFFFFF', fontSize: 92, lineHeight: 96, ...font.heavy, letterSpacing: -4, ...type.num },
  scoreNumWide: { fontSize: 120, lineHeight: 124, letterSpacing: -5 },
  scoreDim: { color: 'rgba(255,255,255,0.5)' },
  scoreKey: { color: 'rgba(255,255,255,0.8)', fontSize: 15, ...font.semibold, marginTop: -4 },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.lg, height: 40, borderRadius: 20 },
  verdictTitle: { color: '#FFFFFF', fontSize: 18, ...font.heavy, letterSpacing: -0.2 },
  verdictLine: { color: 'rgba(255,255,255,0.85)', fontSize: 15, ...font.medium, lineHeight: 21, textAlign: 'center', paddingHorizontal: space.md },
  heroGlass: { borderRadius: 22, padding: space.lg },

  // Bento tiles, as on Home.
  bentoRow: { flexDirection: 'row', gap: space.sm },
  tile: { flex: 1, minWidth: 0, backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: 4 },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileLabel: { color: colors.muted, fontSize: 13, ...font.semibold, flexShrink: 1 },
  tileBig: { color: colors.text, fontSize: 40, lineHeight: 46, ...font.heavy, letterSpacing: -1.4, ...type.num },
  tileFoot: { color: colors.faint, fontSize: 13, ...font.medium },

  // Grouped lists: rows in one card, a hairline between them.
  group: { backgroundColor: colors.surface, borderRadius: 22, overflow: 'hidden' },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 64 },
  hair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: space.lg },
  rowTitle: { color: colors.text, fontSize: 17, ...font.semibold },
  rowSub: { color: colors.muted, fontSize: 13, ...font.regular, marginTop: 1 },

  // The ball ledger: a chip for each kind of ball, its count big beneath.
  ledger: { flexDirection: 'row', justifyContent: 'space-between' },
  ledgerCell: { alignItems: 'center', gap: 6, flex: 1 },
  token: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tokenText: { fontSize: 16, ...font.heavy, ...type.num },
  ledgerNum: { color: colors.text, fontSize: 26, lineHeight: 30, letterSpacing: -0.8, ...font.heavy, ...type.num },
  ledgerKey: { color: colors.faint, fontSize: 12, marginTop: -4, ...font.semibold },

  // Usually, then here.
  usual: { flex: 1, minWidth: 0, backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: space.sm, alignItems: 'flex-start' },
  usualHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  usualNums: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  usualThen: { color: colors.faint, fontSize: 26, lineHeight: 30, letterSpacing: -0.8, ...font.heavy, ...type.num },
  usualNow: { color: colors.text, fontSize: 34, lineHeight: 38, letterSpacing: -1.2, ...font.heavy, ...type.num },
  cmpGap: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 24, paddingHorizontal: 10, borderRadius: radius.pill },
  cmpGapText: { fontSize: 13, ...font.bold },

  note: { color: colors.faint, fontSize: 13, ...font.regular, lineHeight: 18 },
  outIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  outW: { color: ballColors.wicket.fg, fontSize: 16, ...font.heavy },
  meeting: { backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: space.md },
  meetingTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  meetingDay: { color: colors.text, fontSize: 17, ...font.bold },
  outPill: { alignSelf: 'flex-start', height: 24, paddingHorizontal: 10, borderRadius: 12, justifyContent: 'center', backgroundColor: colors.inset, marginTop: 2 },
  outPillText: { color: colors.muted, fontSize: 12, ...font.bold },
  meetingScore: { ...font.heavy, fontSize: 40, lineHeight: 44, letterSpacing: -1.4, color: colors.text, ...type.num },
  meetingBalls: { ...font.semibold, fontSize: 13, color: colors.faint, marginTop: -2 },
  overs: { gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: space.md },
  overLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  overLabel: { width: 26, height: 22, lineHeight: 22, borderRadius: 6, textAlign: 'center', overflow: 'hidden', backgroundColor: colors.inset, color: colors.muted, fontSize: 12, ...font.bold, ...type.num },
  overRuns: { width: 28, textAlign: 'right', color: colors.text, fontSize: 15, ...font.bold, ...type.num },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  duels: { backgroundColor: colors.surface, borderRadius: 22, overflow: 'hidden' },
  duel: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.sm },
  duelHair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: space.lg },
  duelNames: { color: colors.text, fontSize: 17, ...font.semibold },
  duelV: { color: colors.muted, ...font.regular },
  duelSub: { color: colors.muted, fontSize: 13, marginTop: 2, fontVariant: ['tabular-nums'] },
});
