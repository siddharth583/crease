import { Icon } from '../../components/Icon.tsx';
import { useAccess } from '../../store/sync.tsx';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerAvatar } from '../../components/Avatar.tsx';
import { AFTER_FLOOD, Flood, Glass, ScrollEdgeBar, GlassButton, useFloodEdge, FloodZone, HeroCard } from '../../components/Glass.tsx';
import { useLayout, Page, widePad } from '../../components/layout.tsx';
import { StatsNav } from '../../components/StatsNav.tsx';
import { TeamCrest } from '../../components/TeamCrest.tsx';
import { BigTitle, Button, Chip, FadeIn, IconButton, inYear, matchYears, MetaPill, PressableScale, Screen, SectionLabel, Segmented, StatRow, WideHead } from '../../components/ui.tsx';
import { battingAverage, bestFigures, bowlingAverage, bowlingOvers, careerStats, COMMON_TEAM, economy, strikeRate, type Career } from '../../engine/stats.ts';
import { useMatches } from '../../store/matches.tsx';
import { useSquad } from '../../store/squad.ts';
import { colors, font, radius, space, type, FIELD } from '../../theme.ts';

type Board = 'batting' | 'bowling' | 'fielding';

const fmt = (n: number | null, digits = 1) => (n === null ? '–' : n.toFixed(digits));
const dismissals = (c: Career) => c.fielding.catches + c.fielding.runOuts + c.fielding.stumpings;

const BOARDS: Record<Board, { sort: (a: Career, b: Career) => number; has: (c: Career) => boolean; unit: string; short: string; noun: string; most: string }> = {
  batting: {
    sort: (a, b) => b.batting.runs - a.batting.runs || (strikeRate(b) ?? 0) - (strikeRate(a) ?? 0),
    has: (c) => c.batting.innings > 0,
    unit: 'runs',
    short: 'R',
    noun: 'batters',
    most: 'Most runs',
  },
  bowling: {
    sort: (a, b) => b.bowling.wickets - a.bowling.wickets || (economy(a) ?? 99) - (economy(b) ?? 99),
    has: (c) => c.bowling.balls > 0,
    unit: 'wickets',
    short: 'W',
    noun: 'bowlers',
    most: 'Most wickets',
  },
  fielding: {
    sort: (a, b) => dismissals(b) - dismissals(a) || b.fielding.catches - a.fielding.catches,
    has: (c) => dismissals(c) > 0,
    unit: 'dismissals',
    short: 'D',
    noun: 'fielders',
    most: 'Most dismissals',
  },
};

const mainOf = (c: Career, board: Board) => (board === 'batting' ? c.batting.runs : board === 'bowling' ? c.bowling.wickets : dismissals(c));
/** The three smaller figures under the headline: a short word for a row, a long one for the hero. */
const statsOf = (c: Career, board: Board): [short: string, long: string, value: string][] =>
  board === 'batting'
    ? [
        ['Avg', 'Average', fmt(battingAverage(c))],
        ['SR', 'Strike rate', fmt(strikeRate(c))],
        ['HS', 'Best score', `${c.batting.highest}${c.batting.highestNotOut ? '*' : ''}`],
      ]
    : board === 'bowling'
      ? [
          ['Overs', 'Overs', bowlingOvers(c)],
          ['Econ', 'Economy', fmt(economy(c), 2)],
          ['Best', 'Best figures', bestFigures(c)],
        ]
      : [
          ['Catches', 'Catches', String(c.fielding.catches)],
          ['Run outs', 'Run outs', String(c.fielding.runOuts)],
          ['Stumpings', 'Stumpings', String(c.fielding.stumpings)],
        ];

const open = (c: Career) => router.push({ pathname: '/player/[key]', params: { key: c.key } });

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** A filter chip that sits on a flood: glass when off, white when picked, with how many it holds. */
function TintChip({ label, count, on, onPress }: { label: string; count?: number; on: boolean; onPress: () => void }) {
  return (
    <PressableScale
      accessibilityLabel={count !== undefined ? `${label}, ${count}` : label}
      accessibilityState={{ selected: on }}
      scaleTo={0.92}
      hitSlop={4}
      onPress={onPress}
      style={[styles.tintChip, on && styles.tintChipOn]}
    >
      <Text style={[styles.tintChipText, on && { color: '#000000' }]}>{label}</Text>
      {count !== undefined && <Text style={[styles.tintChipCount, on && { color: 'rgba(0,0,0,0.62)' }]}>{count}</Text>}
    </PressableScale>
  );
}

/**
 * The top three on a podium in the leader's colours: second, first, third, each with their face in a glass disc, the
 * figure under it and a glass step with the place on it, the leader's the tallest with their number the biggest.
 * Tap a player to open them.
 */
function Podium({ top, board, wide }: { top: Career[]; board: Board; wide?: boolean }) {
  const unit = BOARDS[board].unit;
  // The photos take what the steps give up, so the podium stays the same height.
  const steps = wide ? [100, 68, 46] : [76, 52, 34];
  return (
    <View style={styles.podium}>
      {[1, 0, 2].map((i) => {
        const c = top[i];
        if (!c) return <View key={i} style={{ flex: 1 }} />;
        const first = i === 0;
        const disc = first ? (wide ? 148 : 120) : wide ? 104 : 84;
        return (
          <PressableScale
            key={c.key}
            scaleTo={0.97}
            onPress={() => open(c)}
            accessibilityLabel={`${c.name}, number ${i + 1} with ${mainOf(c, board)} ${unit}`}
            wrapStyle={{ flex: first ? 1.3 : 1, minWidth: 0 }}
            style={styles.podiumCol}
          >
            <View>
              <Glass tone="onColor" style={[styles.disc, { width: disc, height: disc, borderRadius: disc / 2 }]}>
                <PlayerAvatar name={c.name} size={disc - 8} />
              </Glass>
              {first && (
                <View style={styles.crown}>
                  <Icon name="crown" size={15} color={colors.gold} />
                </View>
              )}
            </View>
            <Text style={[styles.podName, first && { fontSize: 17 }]} numberOfLines={1}>
              {firstName(c.name)}
            </Text>
            <Text style={[styles.podValue, first && (wide ? styles.podValueWide : styles.podValueFirst)]} numberOfLines={1}>
              {mainOf(c, board)}
            </Text>
            <Text style={styles.podUnit}>{unit}</Text>
            <Glass tone="onColor" style={[styles.step, { height: steps[i] }]}>
              <Text style={[styles.stepRank, first && { fontSize: 40, lineHeight: 46 }]}>{i + 1}</Text>
            </Glass>
          </PressableScale>
        );
      })}
    </View>
  );
}

/** The leader's other figures, on glass under the podium. */
function LeaderStats({ c, board }: { c: Career; board: Board }) {
  return (
    <HeroCard style={styles.leaderGlass}>
      <StatRow size={22} items={statsOf(c, board).map(([, label, value]) => ({ value, label }))} />
    </HeroCard>
  );
}

/** A leaderboard row in a grouped list: rank, face, who and for which side, the small figures, the big one at right. */
function Row({ c, rank, board, last }: { c: Career; rank: number; board: Board; last: boolean }) {
  const main = mainOf(c, board);
  return (
    <>
      <PressableScale scaleTo={0.985} onPress={() => open(c)} style={styles.row} accessibilityLabel={`${c.name}, ${c.team}, number ${rank}, ${main} ${BOARDS[board].unit}`}>
        <Text style={[styles.rank, rank <= 3 && { color: colors.gold }]}>{rank}</Text>
        <PlayerAvatar name={c.name} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={styles.name}>
            {c.name}
          </Text>
          <View style={styles.teamLine}>
            {c.team !== COMMON_TEAM && <TeamCrest name={c.team} size={14} />}
            <Text numberOfLines={1} style={styles.team}>
              {c.team}
            </Text>
          </View>
          <Text numberOfLines={1} style={styles.statsLine}>
            {statsOf(c, board)
              .map(([k, , v]) => `${k} ${v}`)
              .join(' · ')}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.mainValue}>{main}</Text>
          <Text style={styles.mainUnit}>{BOARDS[board].unit}</Text>
        </View>
      </PressableScale>
      {!last && <View style={styles.hair} />}
    </>
  );
}

/** A column of the wide leaderboard: what it shows, and how it ranks the table when its head is tapped. */
type Col = { key: string; label: string; value: (c: Career) => string | number; sort: (c: Career) => number; laptop?: boolean; low?: boolean };
const num = (n: number | null, none = -1) => n ?? none;
const COLS: Record<Board, Col[]> = {
  batting: [
    { key: 'm', label: 'Matches', value: (c) => c.matches, sort: (c) => c.matches, laptop: true },
    { key: 'inn', label: 'Inn', value: (c) => c.batting.innings, sort: (c) => c.batting.innings, laptop: true },
    { key: 'runs', label: 'Runs', value: (c) => c.batting.runs, sort: (c) => c.batting.runs },
    { key: 'avg', label: 'Avg', value: (c) => fmt(battingAverage(c)), sort: (c) => num(battingAverage(c)) },
    { key: 'sr', label: 'SR', value: (c) => fmt(strikeRate(c)), sort: (c) => num(strikeRate(c)) },
    { key: 'hs', label: 'HS', value: (c) => `${c.batting.highest}${c.batting.highestNotOut ? '*' : ''}`, sort: (c) => c.batting.highest },
    { key: '50', label: '50s', value: (c) => c.batting.fifties, sort: (c) => c.batting.fifties, laptop: true },
    { key: '4s', label: '4s', value: (c) => c.batting.fours, sort: (c) => c.batting.fours },
    { key: '6s', label: '6s', value: (c) => c.batting.sixes, sort: (c) => c.batting.sixes },
  ],
  bowling: [
    { key: 'm', label: 'Matches', value: (c) => c.matches, sort: (c) => c.matches, laptop: true },
    { key: 'wkts', label: 'Wkts', value: (c) => c.bowling.wickets, sort: (c) => c.bowling.wickets },
    { key: 'ov', label: 'Overs', value: (c) => bowlingOvers(c), sort: (c) => c.bowling.balls },
    { key: 'econ', label: 'Econ', value: (c) => fmt(economy(c), 2), sort: (c) => num(economy(c), 99), low: true },
    { key: 'avg', label: 'Avg', value: (c) => fmt(bowlingAverage(c)), sort: (c) => num(bowlingAverage(c), 999), low: true, laptop: true },
    { key: 'best', label: 'Best', value: (c) => bestFigures(c), sort: (c) => (c.bowling.best ? c.bowling.best.wickets * 1000 - c.bowling.best.runs : -1) },
    { key: 'md', label: 'Mdns', value: (c) => c.bowling.maidens, sort: (c) => c.bowling.maidens, laptop: true },
  ],
  fielding: [
    { key: 'm', label: 'Matches', value: (c) => c.matches, sort: (c) => c.matches, laptop: true },
    { key: 'tot', label: 'Total', value: (c) => dismissals(c), sort: (c) => dismissals(c) },
    { key: 'ct', label: 'Catches', value: (c) => c.fielding.catches, sort: (c) => c.fielding.catches },
    { key: 'ro', label: 'Run outs', value: (c) => c.fielding.runOuts, sort: (c) => c.fielding.runOuts },
    { key: 'st', label: 'Stumpings', value: (c) => c.fielding.stumpings, sort: (c) => c.fielding.stumpings },
  ],
};
const MAIN_COL: Record<Board, string> = { batting: 'runs', bowling: 'wkts', fielding: 'tot' };

/**
 * The leaderboard as a table on a tablet or laptop: every number in its own column, more of them on a laptop, and a
 * column's head re-ranks by it (tap again to go back to the board's own order).
 */
function Table({ rows, board, desk }: { rows: { c: Career; rank: number }[]; board: Board; desk: boolean }) {
  const cols = COLS[board].filter((col) => desk || !col.laptop);
  const [by, setBy] = useState<string | null>(null);
  const col = cols.find((x) => x.key === by);
  const sorted = col ? [...rows].sort((a, b) => (col.low ? col.sort(a.c) - col.sort(b.c) : col.sort(b.c) - col.sort(a.c))) : rows;
  const main = MAIN_COL[board];
  return (
    <View style={styles.table}>
      <View style={[styles.tr, styles.thead]}>
        <Text style={[styles.th, styles.cRank]}>#</Text>
        <Text style={[styles.th, { flex: 1 }]}>Player</Text>
        {cols.map((x) => {
          const on = (by ?? main) === x.key;
          return (
            <Pressable
              key={x.key}
              accessibilityRole="button"
              accessibilityLabel={`Sort by ${x.label}`}
              accessibilityState={{ selected: on }}
              onPress={() => setBy(by === x.key ? null : x.key)}
              style={styles.cNum}
            >
              <Text style={[styles.th, styles.thNum, on && { color: colors.accentInk }]}>
                {x.label}
                {on ? (x.low ? ' ↑' : ' ↓') : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {sorted.map(({ c, rank }, i) => (
        <FadeIn key={`${board}-${c.key}`} delay={Math.min(i, 12) * 25}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Number ${rank}, ${c.name}, ${c.team}`}
            onPress={() => open(c)}
            style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [styles.tr, styles.trBody, i > 0 && styles.trRule, (hovered || pressed) && { backgroundColor: colors.surfaceHi }]}
          >
            <View style={styles.cRank}>
              <Text style={[styles.rank, rank <= 3 && !by && { color: colors.gold }]}>{rank}</Text>
            </View>
            <View style={styles.tdWho}>
              <PlayerAvatar name={c.name} size={36} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={styles.name}>
                  {c.name}
                </Text>
                <View style={styles.teamLine}>
                  {c.team !== COMMON_TEAM && <TeamCrest name={c.team} size={14} />}
                  <Text numberOfLines={1} style={styles.team}>
                    {c.team}
                  </Text>
                </View>
              </View>
            </View>
            {cols.map((x) => (
              <Text key={x.key} style={[styles.td, styles.cNum, x.key === main && styles.tdMain, x.key === by && { color: colors.text }]}>
                {x.value(c)}
              </Text>
            ))}
          </Pressable>
        </FadeIn>
      ))}
    </View>
  );
}

export default function Players() {
  const access = useAccess();
  const { matches } = useMatches();
  const [board, setBoard] = useState<Board>('batting');
  const [query, setQuery] = useState('');
  const { squad } = useSquad();
  const years = useMemo(() => matchYears(matches), [matches]);
  const [year, setYear] = useState<number | null>(null);
  const [team, setTeam] = useState<string | null>(null);
  // The squad decides who counts as one person across teams. A season counts only its own matches.
  const careers = useMemo(() => careerStats(inYear(matches, year)), [matches, squad, year]);
  const allCareers = useMemo(() => careerStats(matches), [matches, squad]);
  const teams = useMemo(() => [...new Set(careers.map((c) => c.team).filter((t) => t !== COMMON_TEAM))].sort(), [careers]);
  const teamNow = team && teams.includes(team) ? team : null;
  const insets = useSafeAreaInsets();
  const edge = useFloodEdge(insets.top + 600);
  const scrollY = useRef(new Animated.Value(0)).current;

  const q = query.trim().toLowerCase();
  const onBoard = careers.filter((c) => BOARDS[board].has(c));
  const ranked = onBoard.filter((c) => !teamNow || c.team === teamNow).sort(BOARDS[board].sort);
  const searching = q.length > 0;
  const list = ranked
    .map((c, i) => ({ c, rank: i + 1 }))
    .filter(({ c }) => !searching || c.name.toLowerCase().includes(q) || c.team.toLowerCase().includes(q));
  // On a wide screen the filters sit above the podium, so it follows them; it stays while searching, so the page
  // doesn't jump under the thumb.
  const podium = ranked.slice(0, 3);
  const layout = useLayout();
  const key = `${board}-${year}-${teamNow}`;
  const leader = ranked[0];
  const tint = FIELD;
  const unit = BOARDS[board].unit;
  const headline = leader
    ? `${leader.name} leads with ${mainOf(leader, board)} ${mainOf(leader, board) === 1 ? unit.replace(/s$/, '') : unit}`
    : careers.length
      ? `No ${BOARDS[board].noun} here yet`
      : 'No stats yet';

  const boards = (
    <Segmented
      value={board}
      onChange={setBoard}
      options={[
        { value: 'batting', label: 'Batting' },
        { value: 'bowling', label: 'Bowling' },
        { value: 'fielding', label: 'Fielding' },
      ]}
    />
  );
  // Each filter says how many on this board it holds.
  const teamCount = (t: string | null) => onBoard.filter((c) => !t || c.team === t).length;
  const yearCount = (y: number | null) => inYear(matches, y).length;
  const yearChips =
    years.length > 1 ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipRow} accessibilityLabel="Filter by season">
        <Chip label="Every season" count={yearCount(null)} selected={year === null} onPress={() => setYear(null)} />
        {years.map((y) => (
          <Chip key={y} label={String(y)} count={yearCount(y)} selected={year === y} onPress={() => setYear(y)} />
        ))}
      </ScrollView>
    ) : null;
  const teamChips =
    teams.length > 1 ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipRow} accessibilityLabel="Filter by team">
        <Chip label="All teams" count={teamCount(null)} selected={teamNow === null} onPress={() => setTeam(null)} icon="shield-outline" />
        {teams.map((t) => (
          <Chip key={t} label={t} count={teamCount(t)} selected={teamNow === t} onPress={() => setTeam(t)} />
        ))}
      </ScrollView>
    ) : null;
  const search = (
    <View style={[styles.search, layout.wide && { flex: 1, minWidth: 200 }]}>
      <Icon name="search" size={18} color={colors.faint} />
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search players or teams"
        placeholderTextColor={colors.faint}
        style={styles.searchInput}
        autoCorrect={false}
        accessibilityLabel="Search players or teams"
      />
      {query.length > 0 && (
        <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
          <Icon name="close-circle" size={18} color={colors.faint} />
        </Pressable>
      )}
    </View>
  );
  const empty = list.length === 0 && (
    <View style={styles.empty}>
      <Text style={styles.emptyBig}>{careers.length ? 'Nobody found' : 'No stats yet'}</Text>
      <Text style={styles.emptyBody}>
        {careers.length
          ? 'No one matches.'
          : 'Name players in a match to see them here.'}
      </Text>
      {!careers.length && access.score && <Button label="Start a match" icon="add" onPress={() => router.push('/new')} style={{ alignSelf: 'flex-start', marginTop: space.md }} />}
    </View>
  );
  const sub = `${ranked.length} ${BOARDS[board].noun}${teamNow ? ` for ${teamNow}` : ''}${year ? ` in ${year}` : ' across every season'}`;

  // On a phone the season and team chips sit under the hero, so they filter only the list beneath them: the hero
  // (headline, pills, podium) always shows the whole board, every season and every team, and moves only with the
  // Batting/Bowling/Fielding picker above it. Once a chip narrows the list, it shows everyone left, ranked from 1.
  const top = (year === null ? careers : allCareers).filter((c) => BOARDS[board].has(c)).sort(BOARDS[board].sort);
  const topLeader = top[0];
  const topHeadline = topLeader
    ? `${topLeader.name} leads with ${mainOf(topLeader, board)} ${mainOf(topLeader, board) === 1 ? unit.replace(/s$/, '') : unit}`
    : allCareers.length
      ? `No ${BOARDS[board].noun} here yet`
      : 'No stats yet';
  const narrowed = teamNow !== null || year !== null;
  const phoneList = searching || narrowed ? list : list.slice(3);
  const phoneLabel = searching ? 'Found' : 'Leaderboard';
  const phoneSub = searching
    ? `${list.length} found`
    : narrowed
      ? [teamNow, year].filter(Boolean).join(' · ')
      : 'from number 4';

  // A tablet or laptop: the nav, the page's title large, the filters along one line, the top three on a panel in the
  // leader's colours, then the whole board as a table with a column for every number.
  if (layout.wide)
    return (
      <Screen>
        <ScrollView contentContainerStyle={widePad(layout.gutter)} keyboardShouldPersistTaps="handled">
          <Page>
            <View style={{ maxWidth: 420 }}>
              <StatsNav />
            </View>
            <View style={{ height: space.lg }} />
            <WideHead title="Stats" sub={`${headline} · ${sub}`} right={<Button variant="ghost" icon="people-outline" label="Squad" onPress={() => router.push('/squad')} style={styles.headButton} />} />
            <View style={styles.filters}>
              <View style={{ width: 320 }}>{boards}</View>
              {search}
            </View>
            {yearChips && <View style={{ marginTop: space.md }}>{yearChips}</View>}
            {teamChips && <View style={{ marginTop: space.sm }}>{teamChips}</View>}
            {podium.length > 0 && leader && (
              <FadeIn key={`p-${key}`} style={{ marginTop: space.xl }}>
                <LinearGradient colors={tint} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.panel}>
                  <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.25)']} style={StyleSheet.absoluteFill} />
                  <View style={styles.pills}>
                    <MetaPill onTint icon="podium-outline" label={BOARDS[board].most} />
                    <MetaPill onTint icon="people-outline" label={`${ranked.length} ${BOARDS[board].noun}`} />
                  </View>
                  <Podium top={podium} board={board} wide />
                  <LeaderStats c={leader} board={board} />
                </LinearGradient>
              </FadeIn>
            )}
            {list.length > 0 && (
              <View style={{ marginTop: space.xl }}>
                <Table key={`t-${key}-${searching}`} rows={list} board={board} desk={layout.desk} />
              </View>
            )}
            {empty}
          </Page>
        </ScrollView>
      </Screen>
    );

  return (
    <Screen style={{ paddingTop: 0 }}>
      <Animated.ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.sm }]}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: Platform.OS !== 'web' })}
      >
        <Flood motif="players" tint={tint} height={edge.height} fade={edge.fade} />
        <FloodZone tint={tint} onLayout={edge.onLayout}>
        <View style={styles.topBar}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <StatsNav onTint />
          </View>
          <GlassButton icon="people-outline" label="The squad" onPress={() => router.push('/squad')} />
        </View>
        <BigTitle onTint title="Stats" sub={topHeadline} style={styles.bigTitle} />
        <View style={styles.boardPicker}>
          {(['batting', 'bowling', 'fielding'] as const).map((b) => (
            <TintChip key={b} label={b[0]!.toUpperCase() + b.slice(1)} count={careers.filter((c) => BOARDS[b].has(c) && (!teamNow || c.team === teamNow)).length} on={board === b} onPress={() => setBoard(b)} />
          ))}
        </View>

        {top.length > 0 && topLeader && (
          <FadeIn key={`p-${board}`} style={styles.hero}>
            <Podium top={top.slice(0, 3)} board={board} />
            <LeaderStats c={topLeader} board={board} />
          </FadeIn>
        )}
        </FloodZone>

        <View style={[styles.filtersPhone, { marginTop: AFTER_FLOOD }]}>
          {yearChips}
          {teamChips}
          {search}
        </View>

        {phoneList.length > 0 && (
          <>
            <SectionLabel sub={phoneSub}>{phoneLabel}</SectionLabel>
            <View style={styles.group}>
              {phoneList.map(({ c, rank }, i) => (
                <Row key={`${key}-${c.key}`} c={c} rank={rank} board={board} last={i === phoneList.length - 1} />
              ))}
            </View>
          </>
        )}

        {empty}
      </Animated.ScrollView>
      <ScrollEdgeBar y={scrollY} from={120} title="Stats" right={<IconButton icon="people-outline" label="The squad" onPress={() => router.push('/squad')} />} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: 132 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bigTitle: { marginTop: space.xl },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.lg },
  boardPicker: { flexDirection: 'row', gap: space.sm, marginTop: space.xl },
  tintChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)' },
  tintChipOn: { backgroundColor: '#FFFFFF' },
  tintChipText: { color: '#FFFFFF', fontSize: 15, ...font.semibold },
  tintChipCount: { color: 'rgba(255,255,255,0.7)', fontSize: 13, ...font.semibold, ...type.num },
  hero: { marginTop: space.xl, gap: space.lg },

  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  podiumCol: { alignItems: 'center' },
  disc: { alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  crown: { position: 'absolute', right: 2, top: 2, width: 28, height: 28, borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  podName: { color: '#FFFFFF', fontSize: 15, ...font.semibold, maxWidth: '100%' },
  podValue: { color: '#FFFFFF', fontSize: 34, lineHeight: 40, ...font.heavy, letterSpacing: -1.2, ...type.num },
  podValueFirst: { fontSize: 64, lineHeight: 70, letterSpacing: -2.6 },
  podValueWide: { fontSize: 88, lineHeight: 94, letterSpacing: -3.5 },
  podUnit: { color: 'rgba(255,255,255,0.75)', fontSize: 13, ...font.medium, marginTop: -2, marginBottom: space.sm },
  step: { alignSelf: 'stretch', borderRadius: 0, borderTopLeftRadius: 18, borderTopRightRadius: 18, alignItems: 'center', paddingTop: space.sm },
  stepRank: { color: 'rgba(255,255,255,0.9)', fontSize: 28, lineHeight: 34, ...font.heavy, ...type.num },
  leaderGlass: { borderRadius: 22, padding: space.lg },

  filtersPhone: { gap: space.md, marginTop: space.xl },
  chipScroll: { marginHorizontal: -space.lg, flexGrow: 0 },
  chipRow: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: 4 },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.inset, borderRadius: radius.md, paddingHorizontal: space.md, height: 44 },
  searchInput: { flex: 1, color: colors.text, fontSize: 17, ...font.regular, height: '100%' },

  group: { backgroundColor: colors.surface, borderRadius: 22, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 72 },
  hair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: space.lg + 24 + space.md + 40 + space.md },
  rank: { width: 24, color: colors.faint, fontSize: 15, ...font.semibold, ...type.num, textAlign: 'center' },
  name: { color: colors.text, fontSize: 17, ...font.semibold },
  teamLine: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  team: { color: colors.muted, fontSize: 13, ...font.regular, flexShrink: 1 },
  statsLine: { color: colors.faint, fontSize: 13, ...font.regular, ...type.num, marginTop: 1 },
  mainValue: { color: colors.text, fontSize: 24, lineHeight: 28, ...font.heavy, letterSpacing: -0.6, ...type.num },
  mainUnit: { color: colors.faint, fontSize: 13, ...font.medium },

  headButton: { height: 46 },
  filters: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' },
  panel: { borderRadius: 28, padding: space.xl, overflow: 'hidden', gap: space.lg },

  table: { backgroundColor: colors.surface, borderRadius: 22, overflow: 'hidden' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg },
  thead: { height: 44, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  trBody: { minHeight: 60 },
  trRule: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  th: { color: colors.faint, fontSize: 13, ...font.semibold },
  thNum: { textAlign: 'right' },
  cRank: { width: 30, alignItems: 'flex-start' },
  cNum: { width: 66, minHeight: 44, justifyContent: 'center', textAlign: 'right' },
  tdWho: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md },
  td: { color: colors.muted, fontSize: 15, ...font.semibold, textAlignVertical: 'center', lineHeight: 44, ...type.num },
  tdMain: { color: colors.text, ...font.heavy, fontSize: 20 },

  empty: { paddingVertical: space.xxl, gap: space.sm },
  emptyBig: { ...font.heavy, fontSize: 40, lineHeight: 46, letterSpacing: -1.4, color: colors.faint },
  emptyBody: { color: colors.muted, fontSize: 15, ...font.regular, maxWidth: 320 },
});
