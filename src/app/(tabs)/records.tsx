import { Icon, type IconName } from '../../components/Icon.tsx';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerAvatar } from '../../components/Avatar.tsx';
import { BallChip, BigTitle, Card, Chip, FadeIn, inYear, matchYears, MetaPill, PressableScale, Screen, Sheet, StatRow, useToast } from '../../components/ui.tsx';
import { Rise, Tug } from '../../components/motion.tsx';
import { AFTER_FLOOD, Flood, Glass, ScrollEdgeBar, useFloodEdge, FloodZone, HeroCard } from '../../components/Glass.tsx';
import { FaceOff } from '../../components/FaceOff.tsx';
import { CategoryTabs } from '../../components/HonoursBoard.tsx';
import { StatsNav } from '../../components/StatsNav.tsx';
import { TeamCrest } from '../../components/TeamCrest.tsx';
import { Columns, useLayout } from '../../components/layout.tsx';
import { BALLS_TO_CALL, headToHead, matchups, records, rivalryContext, teamNames, verdict } from '../../engine/records.ts';
import { useMatches } from '../../store/matches.tsx';
import { useMatchFiles } from '../../store/useMatchFiles.ts';
import { useSquad } from '../../store/squad.ts';
import { plural } from '../../engine/text.ts';
import { colors, font, radius, space, type, FIELD } from '../../theme.ts';

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const openPlayer = (key: string) => () => router.push({ pathname: '/player/[key]', params: { key } });
/** A side's short tag: its last word, first three letters (Copan Royals: ROY). */
const short = (n: string) => (n.trim().split(/\s+/).pop() ?? n).slice(0, 3).toUpperCase();
/** Apple's system fill: the quiet grey for the bars that aren't the record. */
const SYS_FILL = 'rgba(120,120,128,0.2)';
const openMatch = (id: string) => () => router.push({ pathname: '/match/[id]/scorecard', params: { id } });


type Tab = 'bat' | 'bowl' | 'team' | 'rivals';
/** `avatar`: the player's name, for their photo beside the row. */
type Item = { title: string; sub: string; value: number; display: string; unit?: string; avatar?: string; onPress?: () => void };
/** One record: its name, its icon and everyone on it, best first. */
type Def = { key: string; label: string; icon: IconName; items: Item[]; empty?: string };

/** Standard competition ranks: equal values share a place and the next one skips (1, 2, 2, 4). */
const ranksOf = (items: Item[]) => items.map((x, i) => items.findIndex((y) => y.value === x.value) + 1 || i + 1);
/** "Best average (3+ innings)" → the name, and its qualifier to show in grey. */
const splitLabel = (label: string): [string, string | null] => {
  const m = /^(.*?)\s*\((.+)\)$/.exec(label);
  return m ? [m[1]!, m[2]!] : [label, null];
};

/** A record's heading: its name bold, the qualifier in grey after it. */
function BoardHead({ label, count }: { label: string; count?: number }) {
  const [name, qual] = splitLabel(label);
  return (
    <Text style={styles.boardHead} accessibilityRole="header" numberOfLines={2}>
      {name}
      {qual ? <Text style={styles.boardHeadSub}> {qual}</Text> : null}
      {count !== undefined ? <Text style={styles.boardHeadSub}> {count}</Text> : null}
    </Text>
  );
}

/** One record as a grouped list: the holder first (gold), the chasers ranked under, the figure big at the right. */
function Board({ label, items, empty }: Def) {
  const ranks = ranksOf(items);
  const { wide } = useLayout();
  return (
    <View style={wide ? { flex: 1 } : undefined}>
      <BoardHead label={label} />
      <View style={[styles.group, wide && { flex: 1 }]}>
        {items.length === 0 ? (
          <Text style={styles.empty}>{empty ?? 'Nothing yet. Play a few more matches.'}</Text>
        ) : (
          items.map((x, i) => {
            const rank = ranks[i]!;
            const holder = i === 0;
            return (
              <View key={i}>
                {i > 0 && <View style={[styles.hair, { marginLeft: x.avatar ? 104 : 56 }]} />}
                <PressableScale
                  disabled={!x.onPress}
                  dimWhenDisabled={false}
                  scaleTo={0.985}
                  onPress={x.onPress}
                  style={styles.row}
                  accessibilityLabel={holder ? `${label}: ${x.title}, ${x.display}${x.unit ?? ''}` : `${rank}. ${x.title}, ${x.display}${x.unit ?? ''}`}
                >
                  <Text style={[styles.rank, rank <= 3 && { color: colors.gold }]}>{rank}</Text>
                  {x.avatar ? <PlayerAvatar name={x.avatar} size={40} /> : null}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.title} numberOfLines={1}>
                      {x.title}
                    </Text>
                    <Text style={styles.sub} numberOfLines={2}>
                      {holder ? <Text style={{ color: colors.gold, ...font.semibold }}>{ranks[1] === 1 ? 'Joint record · ' : 'Record · '}</Text> : null}
                      {x.sub}
                    </Text>
                  </View>
                  <Text style={[styles.value, holder && styles.valueTop]}>
                    {x.display}
                    {x.unit ? <Text style={styles.unit}>{x.unit}</Text> : null}
                  </Text>
                </PressableScale>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
}

/** A bento tile for a record: what it is small, the figure big, who holds it under. */
function Tile({ def, tall, style }: { def: Def; tall?: boolean; style?: object }) {
  const first = def.items[0]!;
  const [name] = splitLabel(def.label);
  // A bar for each of the top six, but only where the best is the biggest (not lowest totals or economy).
  const top = def.items.slice(0, 6);
  const bars = tall && first.value > 0 && top.every((x) => x.value <= first.value);
  return (
    <PressableScale
      disabled={!first.onPress}
      dimWhenDisabled={false}
      scaleTo={0.97}
      onPress={first.onPress}
      wrapStyle={style}
      style={[styles.tile, tall && styles.tileTall]}
      accessibilityLabel={`${def.label}: ${first.title}, ${first.display}${first.unit ?? ''}`}
    >
      <View style={styles.tileHead}>
        <Icon name={def.icon} size={15} color={colors.gold} style={{ marginTop: 1 }} />
        <Text style={[styles.tileLabel, tall && { color: colors.gold }]} numberOfLines={2}>
          {name}
        </Text>
      </View>
      <Text style={tall ? styles.tileHuge : styles.tileBig} numberOfLines={1} adjustsFontSizeToFit>
        {first.display}
        {first.unit ? <Text style={styles.tileUnit}>{first.unit}</Text> : null}
      </Text>
      <Text style={[styles.tileName, !tall && { marginTop: 'auto' }]} numberOfLines={tall ? 2 : 1}>
        {first.title}
      </Text>
      {bars && (
        <View style={styles.chart} accessibilityLabel={`The top ${top.length} against the record`}>
          <View style={styles.spark}>
            {top.map((x, i) => (
              <View key={i} style={styles.sparkCol}>
                <View style={[styles.sparkBar, { height: `${Math.max(6, (x.value / first.value) * 100)}%`, backgroundColor: i === 0 ? colors.gold : SYS_FILL }]} />
              </View>
            ))}
          </View>
          <View style={styles.sparkBase} />
        </View>
      )}
    </PressableScale>
  );
}

/** The headline records as a bento: the first tall with a bar for each chaser, two stacked beside it, two in a row under. */
function Bento({ defs }: { defs: Def[] }) {
  const live = defs.filter((d) => d.items.length > 0).slice(0, 5);
  if (live.length === 0) return null;
  const [a, b, c, d, e] = live;
  return (
    <View style={styles.bento}>
      <View style={styles.bentoRow}>
        <Tile def={a!} tall style={{ flex: 1.2 }} />
        {(b || c) && (
          <View style={styles.bentoCol}>
            {b && <Tile def={b} style={{ flex: 1 }} />}
            {c && <Tile def={c} style={{ flex: 1 }} />}
          </View>
        )}
      </View>
      {d && (
        <View style={styles.bentoRow}>
          <Tile def={d} style={{ flex: 1.2 }} />
          {e ? <Tile def={e} style={{ flex: 1 }} /> : <View style={{ flex: 1 }} />}
        </View>
      )}
    </View>
  );
}

/** The records of a tab: rising in one after another, a grid on a tablet or laptop. */
function Boards({ children }: { children: ReactNode[] }) {
  const { wide } = useLayout();
  const items = children.map((c, i) => (
    <Rise key={i} index={i} step={60} style={wide ? { flex: 1 } : undefined}>
      {c}
    </Rise>
  ));
  return wide ? (
    <Columns tablet={2} laptop={3} gap={space.lg}>
      {items}
    </Columns>
  ) : (
    <View style={{ gap: space.xl }}>{items}</View>
  );
}

/**
 * The season on the flood: the total runs as the one giant number with the scoring rate under it, then wickets, sixes
 * and fours on glass, then fifties and ducks as pills.
 */
function Season({ s, year, wide }: { s: ReturnType<typeof records>['summary']; year: number | null; wide?: boolean }) {
  const overs = s.balls / 6;
  const rate = overs > 0 ? s.runs / overs : 0;
  const perMatch = s.matches > 0 ? Math.round(s.runs / s.matches) : 0;
  const oversText = `${Math.floor(s.balls / 6)}${s.balls % 6 ? `.${s.balls % 6}` : ''}`;
  return (
    <View
      style={styles.season}
      accessibilityLabel={`Season totals: ${s.runs} runs in ${s.matches} matches and ${oversText} overs, ${rate.toFixed(2)} an over. ${s.wickets} wickets, ${s.sixes} sixes, ${s.fours} fours, ${s.fifties} fifties, ${s.ducks} ducks`}
    >
      <View style={styles.pills}>
        <MetaPill onTint icon="trophy" label={year === null ? 'The season so far' : `${year} season`} />
        <MetaPill onTint icon="calendar-outline" label={plural(s.matches, 'match', 'matches')} />
        <MetaPill onTint icon="time-outline" label={`${oversText} overs`} />
      </View>
      <View>
        <Text style={[styles.seasonRuns, wide && { fontSize: 112, lineHeight: 116 }]} numberOfLines={1} adjustsFontSizeToFit>
          {s.runs.toLocaleString()}
        </Text>
        <Text style={styles.seasonLine}>
          runs · {rate.toFixed(2)} an over · {perMatch} a match
        </Text>
      </View>
      <HeroCard style={styles.seasonGlass}>
        <StatRow
          size={26}
          items={[
            { value: String(s.wickets), label: 'Wickets' },
            { value: String(s.sixes), label: 'Sixes' },
            { value: String(s.fours), label: 'Fours' },
          ]}
        />
      </HeroCard>
      <View style={[styles.pills, { marginTop: -space.sm }]}>
        <MetaPill onTint icon="ribbon" label={s.fifties === 1 ? '1 fifty' : `${s.fifties} fifties`} />
        <MetaPill onTint icon="egg-outline" label={s.ducks === 1 ? '1 duck' : `${s.ducks} ducks`} />
      </View>
    </View>
  );
}

const TABS: { value: Tab; label: string; icon: IconName; mci?: 'cricket' | 'baseball' | 'sword-cross' }[] = [
  // The cricket bat for batting, the ball for bowling, a crest for teams, crossed swords for a duel.
  { value: 'bat', label: 'Batting', icon: 'baseball-outline', mci: 'cricket' },
  { value: 'bowl', label: 'Bowling', icon: 'disc-outline', mci: 'baseball' },
  { value: 'team', label: 'Teams', icon: 'shield-outline' },
  { value: 'rivals', label: 'Rivalries', icon: 'flash-outline', mci: 'sword-cross' },
];

export default function Records() {
  const insets = useSafeAreaInsets();
  const flood = useFloodEdge(insets.top + 700);
  const { matches: everyMatch } = useMatches();
  const { squad } = useSquad();
  const years = useMemo(() => matchYears(everyMatch), [everyMatch]);
  const [year, setYear] = useState<number | null>(null);
  // A season's record book: only its matches count, for every record below.
  const matches = useMemo(() => inYear(everyMatch, year), [everyMatch, year]);
  const r = useMemo(() => records(matches), [matches, squad]);
  const teams = useMemo(() => teamNames(matches), [matches]);
  const [tab, setTab] = useState<Tab>('bat');
  const [a, setA] = useState<string | null>(null);
  const [b, setB] = useState<string | null>(null);
  const ta = a ?? teams[0];
  const tb = b ?? teams.find((t) => t !== ta);
  const h2h = useMemo(() => (ta && tb ? headToHead(matches, ta, tb) : null), [matches, ta, tb]);
  const allDuels = useMemo(() => matchups(matches), [matches, squad]);
  const ctx = useMemo(() => rivalryContext(allDuels), [allDuels]);
  const duels = useMemo(() => allDuels.filter((d) => d.balls >= BALLS_TO_CALL).sort((x, y) => y.balls - x.balls), [allDuels]);
  const [lean, setLean] = useState<'all' | 'batter' | 'bowler' | 'even'>('all');
  const [shown, setShown] = useState(8);
  const leaning = duels.filter((d) => lean === 'all' || verdict(d, ctx).side === lean);
  const leanCount = (k: 'all' | 'batter' | 'bowler' | 'even') => (k === 'all' ? duels.length : duels.filter((d) => verdict(d, ctx).side === k).length);
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const { exportRecordBook } = useMatchFiles(toast.show);
  const layout = useLayout();
  const { wide } = layout;
  // A tablet or laptop: the page at its reading width.
  const side = wide ? Math.max(layout.gutter, (layout.width - layout.maxWidth) / 2) : space.lg;
  const exportBook = async (format: 'pdf' | 'image' | 'file') => {
    if (saving) return;
    setExporting(false);
    setSaving(true);
    await exportRecordBook(format);
    setSaving(false);
  };
  const lead = h2h ? (h2h.winsA === h2h.winsB ? 'All square' : h2h.winsA > h2h.winsB ? `${ta} lead ${h2h.winsA}-${h2h.winsB}` : `${tb} lead ${h2h.winsB}-${h2h.winsA}`) : '';

  // The tabs come back as a glass bar at the top (under the scroll edge on a phone) once their place has scrolled away.
  const scrollY = useRef(new Animated.Value(0)).current;
  const [tabsY, setTabsY] = useState(0);
  const [stuck, setStuck] = useState(false);
  const edge = insets.top + (wide ? 0 : 48);
  useEffect(() => {
    const id = scrollY.addListener(({ value }) => setStuck(tabsY > 0 && value > tabsY - edge));
    return () => scrollY.removeListener(id);
  }, [scrollY, tabsY, edge]);

  const hs = r.highScores[0];
  const standing = !matches.length ? 'No records yet' : hs ? `${hs.name}’s ${hs.runs}${hs.notOut ? '*' : ''} tops the book` : `${plural(matches.length, 'match', 'matches')} of records`;

  const batDefs: Def[] = [
    { key: 'runs', label: 'Most runs', icon: 'trending-up', items: r.mostRuns.map((x) => ({ title: x.name, sub: `${x.team} · ${x.sub}`, value: x.count, display: String(x.count), avatar: x.name, onPress: openPlayer(x.key) })) },
    {
      key: 'hs',
      label: 'Highest scores',
      icon: 'flame',
      items: r.highScores.map((x) => ({ title: x.name, sub: `${plural(x.balls, 'ball')} v ${x.vs} · ${day(x.date)}`, value: x.runs, display: `${x.runs}${x.notOut ? '*' : ''}`, avatar: x.name, onPress: openPlayer(x.key) })),
    },
    { key: 'avg', label: 'Best average (3+ innings)', icon: 'analytics', items: r.bestAverage.map((x) => ({ title: x.name, sub: `${x.team} · ${x.sub}`, value: x.rate, display: x.rate.toFixed(1), avatar: x.name, onPress: openPlayer(x.key) })) },
    { key: 'sr', label: 'Best strike rate (30+ balls)', icon: 'speedometer', items: r.bestStrikeRate.map((x) => ({ title: x.name, sub: x.sub, value: x.rate, display: x.rate.toFixed(0), unit: ' SR', avatar: x.name, onPress: openPlayer(x.key) })) },
    {
      key: 'fast',
      label: 'Fastest innings (15+ balls)',
      icon: 'flash',
      items: r.fastest.map((x) => ({ title: x.name, sub: `${x.runs} off ${x.balls} v ${x.vs} · ${day(x.date)}`, value: (x.runs * 100) / x.balls, display: ((x.runs * 100) / x.balls).toFixed(0), unit: ' SR', avatar: x.name, onPress: openPlayer(x.key) })),
    },
    { key: 'part', label: 'Biggest partnerships', icon: 'people', items: r.partnerships.map((x) => ({ title: x.names, sub: `${plural(x.balls, 'ball')} · ${x.team} v ${x.vs} · ${day(x.date)}`, value: x.runs, display: String(x.runs), onPress: openMatch(x.matchId) })) },
    { key: '6s', label: 'Most sixes', icon: 'rocket', items: r.mostSixes.map((x) => ({ title: x.name, sub: `${x.team} · ${x.sub ?? ''}`, value: x.count, display: String(x.count), avatar: x.name, onPress: openPlayer(x.key) })) },
    { key: '4s', label: 'Most fours', icon: 'arrow-forward-circle', items: r.mostFours.map((x) => ({ title: x.name, sub: `${x.team} · ${x.sub ?? ''}`, value: x.count, display: String(x.count), avatar: x.name, onPress: openPlayer(x.key) })) },
    { key: 'mom', label: 'Most Man of the Match awards', icon: 'star', items: r.mostMoM.map((x) => ({ title: x.name, sub: x.team, value: x.count, display: String(x.count), unit: '×', avatar: x.name, onPress: openPlayer(x.key) })) },
  ];
  const bowlDefs: Def[] = [
    { key: 'wk', label: 'Most wickets', icon: 'trending-up', items: r.mostWickets.map((x) => ({ title: x.name, sub: `${x.team} · ${x.sub}`, value: x.count, display: String(x.count), avatar: x.name, onPress: openPlayer(x.key) })) },
    {
      key: 'bb',
      label: 'Best bowling',
      icon: 'flame',
      items: r.bestBowling.map((x) => ({ title: x.name, sub: `${x.overs} overs v ${x.vs} · ${day(x.date)}`, value: x.wickets * 100 - x.runs, display: `${x.wickets}/${x.runs}`, avatar: x.name, onPress: openPlayer(x.key) })),
    },
    { key: 'eco', label: 'Best economy (6+ overs)', icon: 'lock-closed', items: r.bestEconomy.map((x) => ({ title: x.name, sub: x.sub, value: x.rate, display: x.rate.toFixed(2), unit: ' an over', avatar: x.name, onPress: openPlayer(x.key) })) },
    { key: 'dots', label: 'Most dot balls', icon: 'ellipse-outline', items: r.mostDots.map((x) => ({ title: x.name, sub: `${x.team} · ${x.sub ?? ''}`, value: x.count, display: String(x.count), avatar: x.name, onPress: openPlayer(x.key) })) },
    { key: '4c', label: 'Most fours conceded', icon: 'arrow-forward-circle', items: r.mostFoursConceded.map((x) => ({ title: x.name, sub: `${x.team} · ${x.sub ?? ''}`, value: x.count, display: String(x.count), avatar: x.name, onPress: openPlayer(x.key) })) },
    { key: '6c', label: 'Most sixes conceded', icon: 'rocket', items: r.mostSixesConceded.map((x) => ({ title: x.name, sub: `${x.team} · ${x.sub ?? ''}`, value: x.count, display: String(x.count), avatar: x.name, onPress: openPlayer(x.key) })) },
    { key: 'ext', label: 'Most wides & no-balls', icon: 'warning', empty: 'Not a wide or no-ball yet.', items: r.mostExtras.map((x) => ({ title: x.name, sub: `${x.team} · ${x.sub ?? ''}`, value: x.count, display: String(x.count), avatar: x.name, onPress: openPlayer(x.key) })) },
    { key: 'field', label: 'Most catches, run-outs & stumpings', icon: 'hand-left', items: r.mostDismissals.map((x) => ({ title: x.name, sub: `${x.team} · ${x.sub ?? ''}`, value: x.count, display: String(x.count), avatar: x.name, onPress: openPlayer(x.key) })) },
  ];
  const teamDefs: Def[] = [
    { key: 'wr', label: 'Biggest wins by runs', icon: 'trophy', items: r.biggestWinsByRuns.map((x) => ({ title: x.winner, sub: `beat ${x.loser} · ${day(x.date)}`, value: x.margin, display: String(x.margin), unit: ' runs', onPress: openMatch(x.matchId) })) },
    { key: 'ww', label: 'Biggest wins by wickets', icon: 'trophy-outline', items: r.biggestWinsByWickets.map((x) => ({ title: x.winner, sub: `beat ${x.loser} · ${day(x.date)}`, value: x.margin, display: String(x.margin), unit: ' wkts', onPress: openMatch(x.matchId) })) },
    { key: 'ht', label: 'Highest totals', icon: 'stats-chart', items: r.highestTotals.map((x) => ({ title: x.team, sub: `${x.overs} overs v ${x.vs} · ${day(x.date)}`, value: x.runs, display: `${x.runs}/${x.wickets}`, onPress: openMatch(x.matchId) })) },
    { key: 'lt', label: 'Lowest totals', icon: 'thermometer-outline', items: r.lowestTotals.map((x) => ({ title: x.team, sub: `${x.overs} overs v ${x.vs} · ${day(x.date)}`, value: x.runs, display: `${x.runs}/${x.wickets}`, onPress: openMatch(x.matchId) })) },
    {
      key: 'duck',
      label: 'Hall of shame: most ducks',
      icon: 'egg-outline',
      empty: 'No ducks yet. Everyone’s got off the mark.',
      items: r.mostDucks.map((x) => ({ title: x.name, sub: `${x.team} · ${x.sub ?? ''}`, value: x.count, display: String(x.count), unit: '×', avatar: x.name, onPress: openPlayer(x.key) })),
    },
    {
      key: 'spell',
      label: 'Hall of shame: most expensive spells',
      icon: 'cash-outline',
      items: r.dearestSpells.map((x) => ({ title: x.name, sub: `${x.wickets}/${x.runs} off ${x.overs} overs v ${x.vs} · ${day(x.date)}`, value: x.runs, display: String(x.runs), unit: ' runs', avatar: x.name, onPress: openPlayer(x.key) })),
    },
  ];

  const tabs = <CategoryTabs<Tab> value={tab} onChange={setTab} options={TABS} />;
  const yearChips =
    years.length > 1 ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={!wide && styles.chipScroll} contentContainerStyle={[styles.chipRow, wide && { paddingHorizontal: 0 }]} accessibilityLabel="Filter by season">
        <Chip label="Every season" count={everyMatch.length} selected={year === null} onPress={() => setYear(null)} />
        {years.map((y) => (
          <Chip key={y} label={String(y)} count={inYear(everyMatch, y).length} selected={year === y} onPress={() => setYear(y)} />
        ))}
      </ScrollView>
    ) : null;

  const head = (
    <View style={styles.head}>
      <View style={styles.topBar}>
        <View style={wide ? { width: 420 } : { flex: 1, minWidth: 0 }}>
          <StatsNav onTint />
        </View>
        {/* Export is occasional, so it is a small share button up here, not the hero's main action. */}
        <PressableScale accessibilityLabel={saving ? 'Exporting the record book' : 'Export the record book'} disabled={!matches.length || saving} scaleTo={0.9} onPress={() => setExporting(true)}>
          <Glass tone="onColor" style={styles.barGlass}>
            <Icon name="share-outline" size={20} color="#FFFFFF" />
          </Glass>
        </PressableScale>
      </View>
      <BigTitle onTint title="Record book" sub={standing} />
      <Season s={r.summary} year={year} wide={wide} />
    </View>
  );

  const body = (
    <>
      {tab === 'bat' && (
        <View key="bat" style={styles.tabBody}>
          <Bento defs={batDefs} />
          <Boards>{batDefs.map((d) => <Board {...d} key={d.key} />)}</Boards>
        </View>
      )}

      {tab === 'bowl' && (
        <View key="bowl" style={styles.tabBody}>
          <Bento defs={bowlDefs} />
          <Boards>
            {[
              ...bowlDefs.map((d) => <Board {...d} key={d.key} />),
              <View key="overs" style={wide ? { flex: 1 } : undefined}>
                <BoardHead label="Most expensive overs" />
                <View style={[styles.group, wide && { flex: 1 }]}>
                  {r.dearestOvers.length === 0 && <Text style={styles.empty}>Nothing yet. Play a few more matches.</Text>}
                  {r.dearestOvers.map((o, i) => (
                    <View key={i}>
                      {i > 0 && <View style={[styles.hair, { marginLeft: space.lg }]} />}
                      <PressableScale scaleTo={0.985} onPress={openMatch(o.matchId)} style={styles.overRow} accessibilityLabel={`${o.bowler}, over ${o.over} to ${o.batting}, ${o.runs} runs`}>
                        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
                          <View>
                            <Text style={styles.title} numberOfLines={1}>
                              {o.bowler}
                            </Text>
                            <Text style={styles.sub} numberOfLines={1}>
                              Over {o.over} to {o.batting} · {day(o.date)}
                            </Text>
                          </View>
                          <View style={styles.chips}>
                            {o.balls.map((ball, j) => (
                              <BallChip key={j} ball={ball} size={26} animate />
                            ))}
                          </View>
                        </View>
                        <Text style={[styles.overTotal, i === 0 && { color: colors.danger }]}>{o.runs}</Text>
                      </PressableScale>
                    </View>
                  ))}
                </View>
              </View>,
            ]}
          </Boards>
        </View>
      )}

      {tab === 'team' && (
        <View key="team" style={styles.tabBody}>
          <Bento defs={teamDefs} />
          {h2h && ta && tb && (
            <Rise index={0}>
              <BoardHead label="Head to head" />
              <Card style={{ gap: space.sm, marginBottom: space.md }}>
                <Text style={styles.pickLabel}>Pick two sides</Text>
                <View style={styles.pickRow}>
                  {teams.map((t) => (
                    <Chip key={`a-${t}`} label={t} selected={t === ta} onPress={() => setA(t)} />
                  ))}
                </View>
                <View style={styles.hairFull} />
                <View style={styles.pickRow}>
                  {teams
                    .filter((t) => t !== ta)
                    .map((t) => (
                      <Chip key={`b-${t}`} label={t} tone="violet" selected={t === tb} onPress={() => setB(t)} />
                    ))}
                </View>
              </Card>
              <LinearGradient colors={FIELD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.7 }} style={styles.h2hHero}>
                <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.28)']} style={StyleSheet.absoluteFill} />
                <View style={styles.h2h}>
                  <View style={styles.h2hSide}>
                    <Glass tone="onColor" style={styles.crestDisc}>
                      <TeamCrest name={ta} size={48} />
                    </Glass>
                    <Text style={styles.h2hWins}>{h2h.winsA}</Text>
                    <Text style={styles.h2hName} numberOfLines={2}>
                      {ta}
                    </Text>
                    <Text style={styles.h2hBest}>Best {h2h.bestA}</Text>
                  </View>
                  <View style={styles.h2hMid}>
                    <Text style={styles.h2hPlayed}>{h2h.played}</Text>
                    <Text style={styles.h2hBest}>played</Text>
                  </View>
                  <View style={styles.h2hSide}>
                    <Glass tone="onColor" style={styles.crestDisc}>
                      <TeamCrest name={tb} size={48} />
                    </Glass>
                    <Text style={styles.h2hWins}>{h2h.winsB}</Text>
                    <Text style={styles.h2hName} numberOfLines={2}>
                      {tb}
                    </Text>
                    <Text style={styles.h2hBest}>Best {h2h.bestB}</Text>
                  </View>
                </View>
                {h2h.played > 0 && (
                  <View style={styles.tug}>
                    <Tug edge={(h2h.winsA + 0.001) / (h2h.winsA + h2h.winsB + 0.002)} style={StyleSheet.absoluteFill} leftStyle={styles.tugA} rightStyle={styles.tugB} />
                  </View>
                )}
                <Text style={styles.h2hLead}>
                  {h2h.played ? lead : 'No meetings yet'}
                  {h2h.ties ? ` · ${h2h.ties} drawn or tied` : ''}
                </Text>
                {h2h.recent.length > 0 && (
                  <Glass tone="onColor" style={styles.recentGlass}>
                    {h2h.recent.map((g, i) => (
                      <PressableScale key={g.matchId} scaleTo={0.98} onPress={openMatch(g.matchId)} style={[styles.recent, i > 0 && styles.recentRule]} accessibilityLabel={`${day(g.date)}: ${g.result}`}>
                        <View style={[styles.resultChip, g.winner === 'a' || g.winner === 'b' ? { backgroundColor: '#FFFFFF' } : null]}>
                          <Text style={[styles.resultChipText, g.winner === 'a' || g.winner === 'b' ? { color: '#000000' } : null]}>{g.winner === 'a' ? short(ta) : g.winner === 'b' ? short(tb) : 'TIE'}</Text>
                        </View>
                        <Text style={styles.recentText} numberOfLines={1}>
                          {day(g.date)} · {g.result}
                        </Text>
                        <Icon name="chevron-forward" size={14} color="rgba(255,255,255,0.7)" />
                      </PressableScale>
                    ))}
                  </Glass>
                )}
              </LinearGradient>
            </Rise>
          )}
          <Boards>{teamDefs.map((d) => <Board {...d} key={d.key} />)}</Boards>
        </View>
      )}

      {tab === 'rivals' && (
        <View key="rivals">
          {duels[0] ? (
            <>
              <Rise index={0}>
                <BoardHead label="Rivalry of the season" />
                <Text style={styles.intro}>Most-played duels. Tap for every ball.</Text>
                <FaceOff m={duels[0]} big ctx={ctx} />
              </Rise>
              <Rise index={1}>
                <View style={{ marginTop: space.xl }}>
                  <BoardHead label={`Every rivalry (${BALLS_TO_CALL}+ balls)`} count={leaning.length} />
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={!wide && styles.chipScroll} contentContainerStyle={[styles.chipRow, { paddingBottom: space.md }, wide && { paddingHorizontal: 0 }]}>
                  {(
                    [
                      ['all', 'All'],
                      ['batter', 'Bat on top'],
                      ['bowler', 'Ball on top'],
                      ['even', 'Even'],
                    ] as const
                  ).map(([k, l]) => (
                    <Chip key={k} label={l} count={leanCount(k)} selected={lean === k} tone={k === 'bowler' ? 'violet' : 'accent'} onPress={() => setLean(k)} />
                  ))}
                </ScrollView>
              </Rise>
              {/* A tablet or laptop: the rivalries two to a row (three would cut the names). */}
              <Columns tablet={2} gap={wide ? space.md : space.sm}>
                {leaning.slice(0, shown).map((d, i) => (
                  <Rise key={d.id} index={Math.min(i, 8) + 2} step={50}>
                    <FaceOff m={d} ctx={ctx} />
                  </Rise>
                ))}
              </Columns>
              {leaning.length > shown && (
                <PressableScale onPress={() => setShown(shown + 10)} style={styles.more}>
                  <Text style={styles.moreText}>Show {Math.min(10, leaning.length - shown)} more</Text>
                </PressableScale>
              )}
            </>
          ) : (
            <Card style={{ marginTop: space.lg }}>
              <Text style={styles.empty}>Rivalries appear once a batter has faced a bowler for {BALLS_TO_CALL} balls or more.</Text>
            </Card>
          )}
        </View>
      )}
    </>
  );

  return (
    <Screen style={{ paddingTop: 0 }}>
      <Animated.ScrollView
        contentContainerStyle={{ paddingHorizontal: side, paddingTop: insets.top + (wide ? space.xl : space.sm), paddingBottom: insets.bottom + 130 }}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: Platform.OS !== 'web' })}
      >
        <Flood motif="records" tint={FIELD} height={flood.height} fade={flood.fade} />
        {/* The head sits on the colour; measured, so the flood fades out just under it and the seasons and tabs start on the page. */}
        <FloodZone tint={FIELD} onLayout={flood.onLayout}>{head}</FloodZone>
        {yearChips && <View style={{ marginTop: AFTER_FLOOD }}>{yearChips}</View>}
        <View style={[styles.tabs, !yearChips && { paddingTop: 0, marginTop: AFTER_FLOOD }]} onLayout={(e) => setTabsY(e.nativeEvent.layout.y)}>
          <View style={wide ? { maxWidth: 560 } : null}>{tabs}</View>
        </View>
        <FadeIn key={`${tab}-${year}`}>{body}</FadeIn>
      </Animated.ScrollView>
      {!wide && <ScrollEdgeBar y={scrollY} from={120} title="Record book" />}
      {stuck && (
        <View style={[styles.floatTabs, { top: edge }, wide && { paddingTop: insets.top + space.sm, paddingHorizontal: side }]}>
          <Glass style={[StyleSheet.absoluteFill, { borderRadius: 0, borderWidth: 0, borderBottomWidth: StyleSheet.hairlineWidth }]} intensity={60} />
          <View style={wide ? { maxWidth: 560 } : null}>{tabs}</View>
        </View>
      )}
      <Sheet visible={exporting} onClose={() => setExporting(false)} title="Export record book">
        <View style={{ gap: space.md }}>
          <View style={styles.optionGroup}>
            {(
              [
                { format: 'pdf', icon: 'document-text', title: 'PDF', body: 'Every record, to read, print or send to anyone' },
                { format: 'image', icon: 'image', title: 'Image', body: 'The whole record book as one picture, to post in the group' },
                { format: 'file', icon: 'swap-horizontal', title: 'Record book file', body: `All ${plural(matches.length, 'match', 'matches')}, to import into Crease on another phone` },
              ] as { format: 'pdf' | 'image' | 'file'; icon: IconName; title: string; body: string }[]
            ).map((o, i) => (
              <View key={o.format}>
                {i > 0 && <View style={[styles.hair, { marginLeft: 72 }]} />}
                <PressableScale scaleTo={0.98} onPress={() => exportBook(o.format)} style={styles.option} accessibilityLabel={`${o.title}: ${o.body}`}>
                  <View style={styles.optionIcon}>
                    <Icon name={o.icon} size={20} color={colors.accentInk} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.optionTitle}>{o.title}</Text>
                    <Text style={styles.optionBody}>{o.body}</Text>
                  </View>
                  <Icon name="chevron-forward" size={18} color={colors.faint} />
                </PressableScale>
              </View>
            ))}
          </View>
          <Text style={styles.optionNote}>
            Importing a record book file adds its matches to yours; matches you already have are kept, and every record is
            worked out again.
          </Text>
        </View>
      </Sheet>
      {toast.element}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.xl },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  season: { gap: space.lg },
  seasonRuns: { color: '#FFFFFF', fontSize: 96, lineHeight: 102, ...font.heavy, letterSpacing: -4, ...type.num },
  seasonLine: { color: 'rgba(255,255,255,0.8)', fontSize: 15, ...font.semibold, ...type.num, marginTop: -2 },
  seasonGlass: { borderRadius: 22, padding: space.lg },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  heroGo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 56, borderRadius: radius.pill, backgroundColor: '#FFFFFF', boxShadow: '0px 10px 30px rgba(0,0,0,0.25)' },
  heroGoText: { color: '#000000', ...font.semibold, fontSize: 17 },
  barGlass: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  roundGlass: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  chipScroll: { marginHorizontal: -space.lg, flexGrow: 0 },
  chipRow: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: 4 },
  tabs: { paddingTop: space.xl, paddingBottom: space.lg },
  floatTabs: { position: 'absolute', left: 0, right: 0, paddingHorizontal: space.lg, paddingVertical: space.sm, zIndex: 49 },
  tabBody: { gap: space.xl },

  bento: { gap: space.sm },
  bentoRow: { flexDirection: 'row', gap: space.sm },
  bentoCol: { flex: 1, gap: space.sm },
  tile: { flex: 1, backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: 4 },
  tileTall: { minHeight: 236 },
  tileHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  tileLabel: { flex: 1, color: colors.muted, fontSize: 13, ...font.semibold },
  tileHuge: { color: colors.text, fontSize: 56, lineHeight: 62, ...font.heavy, letterSpacing: -2.2, ...type.num, marginTop: 4 },
  tileBig: { color: colors.text, fontSize: 34, lineHeight: 40, ...font.heavy, letterSpacing: -1.2, ...type.num },
  tileUnit: { color: colors.faint, fontSize: 15, ...font.semibold, letterSpacing: 0 },
  tileName: { color: colors.text, fontSize: 15, ...font.semibold },
  chart: { flex: 1, marginTop: space.md },
  spark: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  sparkCol: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  sparkBar: { width: '100%', borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 1, borderBottomRightRadius: 1 },
  sparkBase: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },

  boardHead: { color: colors.text, fontSize: 22, lineHeight: 28, ...font.heavy, letterSpacing: -0.5, marginBottom: space.md, paddingHorizontal: 2 },
  boardHeadSub: { color: colors.faint },
  group: { backgroundColor: colors.surface, borderRadius: 22, overflow: 'hidden' },
  hair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  hairFull: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  empty: { color: colors.muted, fontSize: 15, ...font.regular, lineHeight: 20, padding: space.lg },
  intro: { color: colors.muted, fontSize: 15, ...font.regular, lineHeight: 20, marginTop: -space.sm, marginBottom: space.md, paddingHorizontal: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 64 },
  rank: { width: 24, textAlign: 'center', fontSize: 15, ...font.semibold, color: colors.faint, ...type.num },
  title: { color: colors.text, fontSize: 17, ...font.semibold },
  sub: { color: colors.muted, fontSize: 13, ...font.regular, marginTop: 1 },
  value: { ...font.bold, fontSize: 20, color: colors.text, ...type.num },
  valueTop: { ...font.heavy, fontSize: 26, letterSpacing: -0.6 },
  unit: { ...font.medium, fontSize: 13, color: colors.faint, letterSpacing: 0 },
  overRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  overTotal: { ...font.heavy, fontSize: 28, letterSpacing: -0.8, color: colors.text, ...type.num },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  more: { padding: space.md, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  moreText: { color: colors.accentInk, fontSize: 15, ...font.semibold },
  pickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pickLabel: { color: colors.muted, fontSize: 13, ...font.semibold },

  h2hHero: { borderRadius: 28, padding: space.xl, overflow: 'hidden', gap: space.md },
  h2h: { flexDirection: 'row', alignItems: 'flex-start' },
  h2hSide: { flex: 1, alignItems: 'center', gap: 2 },
  crestDisc: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  h2hMid: { alignItems: 'center', paddingTop: 100, width: 56 },
  h2hWins: { color: '#FFFFFF', ...font.heavy, fontSize: 64, lineHeight: 68, letterSpacing: -2.6, ...type.num },
  h2hName: { color: '#FFFFFF', ...font.semibold, fontSize: 15, lineHeight: 19, textAlign: 'center' },
  h2hBest: { color: 'rgba(255,255,255,0.75)', fontSize: 13, ...font.medium },
  h2hPlayed: { color: '#FFFFFF', ...font.heavy, fontSize: 28, ...type.num },
  h2hLead: { color: '#FFFFFF', ...font.bold, fontSize: 17, textAlign: 'center' },
  tug: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.2)', marginTop: space.sm },
  tugA: { borderRadius: 4, backgroundColor: '#FFFFFF' },
  tugB: { borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.35)' },
  recentGlass: { borderRadius: 20, paddingHorizontal: space.md },
  recent: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingVertical: 4 },
  recentRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.25)' },
  resultChip: { minWidth: 44, height: 22, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, backgroundColor: 'rgba(255,255,255,0.2)' },
  resultChipText: { color: '#FFFFFF', fontSize: 11, ...font.heavy },
  recentText: { flex: 1, color: 'rgba(255,255,255,0.9)', fontSize: 13, ...font.semibold },

  optionGroup: { backgroundColor: colors.surfaceHi, borderRadius: radius.xl, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  optionIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentDim },
  optionTitle: { ...font.semibold, fontSize: 17, color: colors.text },
  optionBody: { color: colors.muted, fontSize: 13, ...font.regular, marginTop: 2 },
  optionNote: { color: colors.muted, fontSize: 13, ...font.regular, lineHeight: 18 },
});
