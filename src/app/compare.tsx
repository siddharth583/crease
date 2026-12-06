import { Icon } from '../components/Icon.tsx';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerAvatar, PlayerFigure } from '../components/Avatar.tsx';
import { photoFor } from '../engine/photos.ts';
import { usePhotos } from '../store/sync.tsx';
import { BigTitle, IconButton, MetaPill, PressableScale, Screen, SectionLabel } from '../components/ui.tsx';
import { AFTER_FLOOD, Flood, Glass, ScrollEdgeBar, GlassButton, useFloodEdge, FloodZone } from '../components/Glass.tsx';
import { GrowBar, Rise } from '../components/motion.tsx';
import { TeamCrest } from '../components/TeamCrest.tsx';
import { Columns, Page, useLayout } from '../components/layout.tsx';
import { COMMON_TEAM, battingAverage, bestFigures, bowlingAverage, bowlingOvers, careerStats, economy, strikeRate, type Career } from '../engine/stats.ts';
import { useMatches } from '../store/matches.tsx';
import { useSquad } from '../store/squad.ts';
import { colors, font, ink, radius, space, teamTheme, type, FIELD } from '../theme.ts';

// Two players side by side: a face-off on their two sides' colours, how many categories each leads big on either
// side, then every figure as a pair of bars from the middle, the better one lit. Opened from a player's page; the
// second player is picked here.

const fmt = (n: number | null, digits = 1) => (n === null ? '–' : n.toFixed(digits));

/** One line of the card: its label, each player's figure, and which is better (higher, or lower where less is better). */
type Line = { label: string; a: string; b: string; better: 'a' | 'b' | null; na: number; nb: number; unit?: string };
function line(label: string, a: number | null, b: number | null, show: (n: number | null) => string, lowerWins = false): Line {
  const better = a === null || b === null || a === b ? null : (a > b) !== lowerWins ? 'a' : 'b';
  return { label, a: show(a), b: show(b), better, na: a ?? 0, nb: b ?? 0 };
}
const whole = (n: number | null) => (n === null ? '–' : String(n));
const bestValue = (c: Career) => (c.bowling.best ? c.bowling.best.wickets * 1000 - c.bowling.best.runs : null);

function lines(a: Career, b: Career): { title: string; rows: Line[] }[] {
  return [
    { title: 'Overall', rows: [line('Matches', a.matches, b.matches, whole)] },
    {
      title: 'Batting',
      rows: [
        line('Runs', a.batting.runs, b.batting.runs, whole),
        line('Average', battingAverage(a), battingAverage(b), (n) => fmt(n)),
        line('Strike rate', strikeRate(a), strikeRate(b), (n) => fmt(n)),
        { ...line('Highest score', a.batting.highest, b.batting.highest, whole), a: `${a.batting.highest}${a.batting.highestNotOut ? '*' : ''}`, b: `${b.batting.highest}${b.batting.highestNotOut ? '*' : ''}` },
        line('50s', a.batting.fifties, b.batting.fifties, whole),
        line('Sixes', a.batting.sixes, b.batting.sixes, whole),
      ],
    },
    {
      title: 'Bowling',
      rows: [
        line('Wickets', a.bowling.wickets, b.bowling.wickets, whole),
        line('Economy', economy(a), economy(b), (n) => fmt(n, 2), true),
        line('Average', bowlingAverage(a), bowlingAverage(b), (n) => fmt(n), true),
        { ...line('Best figures', bestValue(a), bestValue(b), whole), a: bestFigures(a), b: bestFigures(b) },
        { ...line('Overs bowled', a.bowling.balls, b.bowling.balls, whole), a: bowlingOvers(a), b: bowlingOvers(b), better: null },
      ],
    },
    {
      title: 'Fielding',
      rows: [line('Catches', a.fielding.catches, b.fielding.catches, whole), line('Run outs', a.fielding.runOuts, b.fielding.runOuts, whole)],
    },
  ];
}

/** One side of the face-off: the player standing there (or their initials in a glass disc), their side's crest on its rim, the name and the side under it. */
function Face({ c, wide }: { c: Career; wide: boolean }) {
  const disc = wide ? 144 : 112;
  const photos = usePhotos();
  return (
    <PressableScale scaleTo={0.97} wrapStyle={{ flex: 1, minWidth: 0 }} style={styles.side} onPress={() => router.push({ pathname: '/player/[key]', params: { key: c.key } })} accessibilityLabel={`${c.name}, open profile`}>
      <View>
        <PlayerFigure
          photo={photoFor(photos, c.name)}
          width={disc + 16}
          height={disc + 36}
          fallback={
            <Glass tone="onColor" style={[styles.disc, { width: disc, height: disc, borderRadius: disc / 2 }]}>
              <PlayerAvatar name={c.name} size={disc - 16} />
            </Glass>
          }
        />
        {c.team !== COMMON_TEAM && (
          <View style={styles.crestBadge}>
            <TeamCrest name={c.team} size={wide ? 34 : 28} />
          </View>
        )}
      </View>
      <Text style={[styles.sideName, wide && styles.sideNameWide]} numberOfLines={2}>
        {c.name}
      </Text>
      <Text style={styles.sideTeam} numberOfLines={2}>
        {c.team}
        {'\n'}
        {c.matches} match{c.matches === 1 ? '' : 'es'}
      </Text>
    </PressableScale>
  );
}

/** Everyone but the first player, to pick the second: a search and the list, most matches first. */
function Picker({ careers, not, onPick }: { careers: Career[]; not: string; onPick: (key: string) => void }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const list = careers
    .filter((c) => c.key !== not && (!q || c.name.toLowerCase().includes(q) || c.team.toLowerCase().includes(q)))
    .sort((x, y) => y.matches - x.matches || x.name.localeCompare(y.name));
  return (
    <View style={{ gap: space.md }}>
      <View style={styles.search}>
        <Icon name="search" size={18} color={colors.faint} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search players"
          placeholderTextColor={colors.faint}
          style={styles.searchInput}
          autoCorrect={false}
          accessibilityLabel="Search players"
        />
      </View>
      {/* A tablet or laptop: the players as a grid to pick from. */}
      <Columns tablet={2} laptop={3} gap={space.sm}>
        {list.map((c) => (
          <PressableScale key={c.key} scaleTo={0.98} onPress={() => onPick(c.key)} style={styles.pick} accessibilityLabel={`Compare with ${c.name}`}>
            <PlayerAvatar name={c.name} size={40} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.pickName} numberOfLines={2}>
                {c.name}
              </Text>
              <Text style={styles.pickSub} numberOfLines={1}>
                {c.team} · {c.matches} match{c.matches === 1 ? '' : 'es'}
              </Text>
            </View>
            <Icon name="chevron-forward" size={16} color={colors.faint} />
          </PressableScale>
        ))}
      </Columns>
      {list.length === 0 && <Text style={styles.pickSub}>No one else matches that search.</Text>}
    </View>
  );
}

export default function Compare() {
  const insets = useSafeAreaInsets();
  const edge = useFloodEdge(insets.top + 380);
  const { a: aKey, b: bKey } = useLocalSearchParams<{ a: string; b?: string }>();
  const { matches } = useMatches();
  const { squad } = useSquad();
  const careers = useMemo(() => careerStats(matches), [matches, squad]);
  // Opened with nobody (or someone unknown), the first player is picked here too, so the page is never a dead end.
  const [first, setFirst] = useState<string | null>(aKey ?? null);
  const [picked, setPicked] = useState<string | null>(bKey ?? null);
  const [picking, setPicking] = useState(!bKey);
  const scrollY = useRef(new Animated.Value(0)).current;
  const a = careers.find((c) => c.key === first);
  const b = picked ? careers.find((c) => c.key === picked) : undefined;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/players'));
  const layout = useLayout();
  const { wide } = layout;
  const groups = a && b ? lines(a, b) : [];
  const facing = Boolean(a && b && !picking);
  // Each side's bar wears its own colour; two of the same colour keep the second in cyan, so they're told apart.
  const colA = teamTheme(a?.team).accent;
  const colBRaw = teamTheme(b?.team).accent;
  const colB = colBRaw === colA ? colors.cyan : colBRaw;
  const tint = FIELD;

  // Side by side on a tablet or laptop: overall over batting beside bowling over fielding, the two columns the same
  // number of lines, so they end level.
  const table = (g: (typeof groups)[number], gi: number) => (
    <View key={g.title}>
      {/* The first table of each column starts the page under the flood, which already leaves room above it. */}
      <SectionLabel flush={gi === 0 || (wide && gi === 2)}>{g.title}</SectionLabel>
      <View style={styles.group}>
        {g.rows.map((r, i) => {
          // Bars grow outwards from the middle; the lower-is-better rows still show the raw size, the better figure is lit.
          const most = Math.max(r.na, r.nb);
          const sa = most ? r.na / most : 0;
          const sb = most ? r.nb / most : 0;
          return (
            <Rise key={r.label} index={gi * 3 + i} step={40}>
              {i > 0 && <View style={styles.hair} />}
              <View style={styles.crow} accessibilityLabel={`${r.label}: ${a?.name} ${r.a}, ${b?.name} ${r.b}${r.better ? `. ${r.better === 'a' ? a?.name : b?.name} is better` : ''}`}>
                <View style={styles.cline}>
                  <Text style={[styles.value, r.better === 'a' && styles.better]} numberOfLines={1}>
                    {r.a}
                  </Text>
                  <Text style={styles.clabel} numberOfLines={1}>
                    {r.label}
                  </Text>
                  <Text style={[styles.value, { textAlign: 'right' }, r.better === 'b' && styles.better]} numberOfLines={1}>
                    {r.b}
                  </Text>
                </View>
                <View style={styles.bars}>
                  <GrowBar share={sa} trackStyle={[styles.track, { alignItems: 'flex-end' }]} style={[styles.bar, { backgroundColor: r.better === 'a' ? colA : ink(0.18) }]} />
                  <GrowBar share={sb} trackStyle={[styles.track, { alignItems: 'flex-start' }]} style={[styles.bar, { backgroundColor: r.better === 'b' ? colB : ink(0.18) }]} />
                </View>
              </View>
            </Rise>
          );
        })}
      </View>
    </View>
  );
  const edgeA = groups.flatMap((g) => g.rows).filter((r) => r.better === 'a').length;
  const edgeB = groups.flatMap((g) => g.rows).filter((r) => r.better === 'b').length;

  const topBar = (
    <View style={styles.topBar}>
      <GlassButton icon="chevron-back" label="Back" onPress={back} />
      <Text style={styles.topTitle}>Compare</Text>
      <View style={{ width: 44 }} />
    </View>
  );

  return (
    <Screen style={{ paddingTop: 0 }}>
      <Animated.ScrollView
        contentContainerStyle={{ paddingHorizontal: wide ? layout.gutter : space.lg, paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.xxl }}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: Platform.OS !== 'web' })}
      >
        <Flood motif="duel" tint={tint} height={edge.height} fade={edge.fade} />
        {/* What sits on the colour, measured, so the flood fades out just under it and the page starts below. */}
        <FloodZone tint={tint} onLayout={edge.onLayout}>
          <Page max={980}>
            {topBar}
            {!a ? (
              <BigTitle onTint title="Pick two" sub="side by side" style={{ marginTop: space.md }} />
            ) : !facing || !b ? (
              <View style={styles.pickHero}>
                <Glass tone="onColor" style={[styles.disc, { width: 88, height: 88, borderRadius: 44 }]}>
                  <PlayerAvatar name={a.name} size={74} />
                </Glass>
                <BigTitle onTint title={a.name} sub="with whom?" style={{ flex: 1 }} />
              </View>
            ) : (
              <View style={styles.heroBare}>
                <View style={styles.pills}>
                  <MetaPill onTint icon="stats-chart" label={`${edgeA + edgeB} categories decided`} />
                </View>
                <View style={styles.faces}>
                  <Face c={a} wide={wide} />
                  <Text style={styles.vsText}>VS</Text>
                  <Face c={b} wide={wide} />
                </View>
                {/* The one big number, each side's: how many categories they lead. */}
                <View style={styles.score} accessibilityLabel={`Categories led: ${a.name} ${edgeA}, ${b.name} ${edgeB}, of ${edgeA + edgeB} decided`}>
                  <Text style={[styles.scoreNum, edgeA < edgeB && styles.scoreBehind]}>{edgeA}</Text>
                  <View style={styles.scoreMid}>
                    <Text style={styles.scoreLabel}>Categories{'\n'}led</Text>
                  </View>
                  <Text style={[styles.scoreNum, { textAlign: 'right' }, edgeB < edgeA && styles.scoreBehind]}>{edgeB}</Text>
                </View>
                <PressableScale onPress={() => setPicking(true)} style={styles.heroGo} accessibilityLabel="Pick another player to compare">
                  <Icon name="swap-horizontal" size={18} color="#000000" />
                  <Text style={styles.heroGoText}>Pick another player</Text>
                </PressableScale>
              </View>
            )}
          </Page>
        </FloodZone>
        <Page max={980} style={{ marginTop: AFTER_FLOOD }}>
          {!a ? (
            <>
              <SectionLabel flush sub="most played">First player</SectionLabel>
              <Picker careers={careers} not="" onPick={setFirst} />
            </>
          ) : !facing || !b ? (
            <>
              <SectionLabel flush sub="most played">Pick a player</SectionLabel>
              <Picker
                careers={careers}
                not={a.key}
                onPick={(key) => {
                  setPicked(key);
                  setPicking(false);
                }}
              />
            </>
          ) : (
            <>
              {wide ? (
                <Columns weights={[1, 1]} gap={space.lg}>
                  <View>{groups.slice(0, 2).map((g, i) => table(g, i))}</View>
                  <View>{groups.slice(2).map((g, i) => table(g, i + 2))}</View>
                </Columns>
              ) : (
                groups.map((g, i) => table(g, i))
              )}
              <Text style={[styles.pickSub, { marginTop: space.lg }]}>Lower is better for economy and bowling average.</Text>
            </>
          )}
        </Page>
      </Animated.ScrollView>
      <ScrollEdgeBar
        y={scrollY}
        from={facing ? 320 : 120}
        title={a && b && facing ? `${a.name.split(' ')[0]} v ${b.name.split(' ')[0]}` : 'Compare'}
        left={<IconButton icon="chevron-back" label="Back" onPress={back} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.xl },
  topTitle: { color: '#FFFFFF', fontSize: 17, ...font.semibold },

  // The face-off on the flood: white type on the two sides' colours.
  heroBare: { gap: space.xl, paddingBottom: space.sm },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  faces: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  side: { alignItems: 'center', gap: space.sm },
  disc: { alignItems: 'center', justifyContent: 'center' },
  crestBadge: { position: 'absolute', right: 0, bottom: 0 },
  sideName: { color: '#FFFFFF', fontSize: 19, lineHeight: 23, ...font.heavy, letterSpacing: -0.3, textAlign: 'center' },
  sideNameWide: { fontSize: 26, lineHeight: 30, letterSpacing: -0.6 },
  sideTeam: { color: 'rgba(255,255,255,0.75)', fontSize: 13, ...font.medium, textAlign: 'center' },
  vsText: { color: 'rgba(255,255,255,0.55)', fontSize: 30, ...font.heavy, fontStyle: 'italic', letterSpacing: -1, marginTop: 38 },
  score: { flexDirection: 'row', alignItems: 'center', marginTop: -space.sm },
  scoreNum: { flex: 1, color: '#FFFFFF', fontSize: 96, lineHeight: 100, ...font.heavy, letterSpacing: -4, ...type.num },
  scoreBehind: { color: 'rgba(255,255,255,0.45)' },
  scoreMid: { alignItems: 'center', paddingHorizontal: space.sm },
  scoreLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 13, lineHeight: 17, ...font.semibold, textAlign: 'center' },
  heroGo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 56, borderRadius: radius.pill, backgroundColor: '#FFFFFF', boxShadow: '0px 10px 30px rgba(0,0,0,0.25)' },
  heroGoText: { color: '#000000', ...font.semibold, fontSize: 17 },
  pickHero: { flexDirection: 'row', alignItems: 'center', gap: space.lg },

  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: space.md, height: 44 },
  searchInput: { flex: 1, color: colors.text, fontSize: 17, ...font.regular, height: '100%' },
  pick: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: 20, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 64 },
  pickName: { color: colors.text, fontSize: 17, ...font.semibold },
  pickSub: { color: colors.muted, fontSize: 13, ...font.regular, lineHeight: 18 },

  // The figures, pair by pair: a grouped card, a hairline between rows.
  group: { backgroundColor: colors.surface, borderRadius: 22, overflow: 'hidden' },
  hair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: space.lg },
  crow: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: 10 },
  cline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  clabel: { flex: 1, color: colors.muted, fontSize: 13, ...font.semibold, textAlign: 'center' },
  value: { width: 76, color: colors.muted, fontSize: 20, ...font.semibold, ...type.num },
  better: { color: colors.text, ...font.heavy },
  bars: { flexDirection: 'row', gap: 4 },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: ink(0.06), overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4 },
});
