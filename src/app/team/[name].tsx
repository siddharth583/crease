import { Icon } from '../../components/Icon.tsx';
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useMemo, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerAvatar } from '../../components/Avatar.tsx';
import { Flood, Glass, ScrollEdgeBar, GlassButton } from '../../components/Glass.tsx';
import { CountUp, GrowBar, PopIn, Rise, Tug } from '../../components/motion.tsx';
import { FormBadge } from '../../components/Ratings.tsx';
import { Stars } from '../../components/Stars.tsx';
import { TeamCrest } from '../../components/TeamCrest.tsx';
import { RoleIcon, ROLE_NAME, useSquadByName } from '../../components/TeamsX.tsx';
import { Page, useLayout } from '../../components/layout.tsx';
import { Card, IconButton, MetaPill, PageToneProvider, PressableScale, Screen, SectionLabel, usePageTone } from '../../components/ui.tsx';
import { headToHead, teamNames } from '../../engine/records.ts';
import { allSeries, keyFor, seriesWon } from '../../engine/stats.ts';
import { teamProfile, type TeamLeader, type TeamResult } from '../../engine/teamPage.ts';
import { overall } from '../../engine/squad.ts';
import { nameKey, recentResults, sideStrength, strengthOf, strengths } from '../../engine/teams.ts';
import { useMatches } from '../../store/matches.tsx';
import { useSquad } from '../../store/squad.ts';
import { colors, font, ownTeamTheme, radius, space, teamTheme, type TeamTheme, type, sideTint } from '../../theme.ts';

// One side: its record and form, its squad with their form, who scores its runs and takes its wickets, its best and
// worst totals, how it does against the other side, and every result. The page opens flooded in the side's colours.

const openMatch = (id: string) => router.push({ pathname: '/match/[id]/scorecard', params: { id } });
const openPlayer = (key: string) => router.push({ pathname: '/player/[key]', params: { key } });
const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });


/** The last results as pills on the flood: a win white, a loss a ghost, anything else outlined. */
function FormPills({ results, size = 28 }: { results: ('W' | 'L' | 'T' | 'D')[]; size?: number }) {
  if (!results.length) return null;
  return (
    <View style={styles.pills} accessibilityLabel={`Last ${results.length} results, newest first: ${results.join(' ')}`}>
      {results.map((r, i) => (
        <PopIn key={i} delay={i * 70} turn={-18}>
          <View
            style={[
              styles.pill,
              { width: size, height: size, borderRadius: size * 0.32 },
              r === 'W' ? { backgroundColor: '#FFFFFF' } : r === 'L' ? { backgroundColor: 'rgba(255,255,255,0.16)' } : { borderWidth: 1, borderColor: 'rgba(255,255,255,0.55)' },
            ]}
          >
            <Text style={[styles.pillText, { fontSize: size * 0.46 }, r === 'W' ? { color: 'rgba(0,0,0,0.78)' } : { color: '#FFFFFF' }]}>{r}</Text>
          </View>
        </PopIn>
      ))}
    </View>
  );
}

/** One leader board as a grouped list under a small grey heading: the first value in the side's colour. */
function Leaders({ title, unit, rows }: { title: string; unit: string; rows: TeamLeader[] }) {
  const teamInk = usePageTone()?.ink ?? colors.text;
  if (!rows.length) return null;
  return (
    <View>
      <Text style={styles.groupHead} accessibilityRole="header">
        {title}
      </Text>
      <Card style={styles.group}>
        {rows.map((x, i) => (
          <Fragment key={x.key}>
            {i > 0 && <View style={[styles.hair, { marginLeft: space.lg + 36 + space.md }]} />}
            <PressableScale scaleTo={0.98} onPress={() => openPlayer(x.key)} style={styles.leader} accessibilityLabel={`${x.name}, ${x.value} ${unit}`}>
              <PlayerAvatar name={x.name} size={36} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {x.name}
                </Text>
                {x.sub ? <Text style={styles.rowSub}>{x.sub}</Text> : null}
              </View>
              <Text style={[styles.leaderValue, i === 0 && [styles.leaderTop, { color: teamInk }]]}>{x.value}</Text>
              <Icon name="chevron-forward" size={14} color={colors.faint} />
            </PressableScale>
          </Fragment>
        ))}
      </Card>
    </View>
  );
}

/** An honours tile, gold-tinted: the side's best in one thing. */
function Honour({ label, value, unit, who, sub, onPress }: { label: string; value: number; unit: string; who?: string; sub?: string; onPress?: () => void }) {
  const inner = (
    <View style={styles.honour}>
      <View style={styles.honourTop}>
        <Icon name="star" size={13} color={colors.gold} />
        <Text style={styles.tileLabel}>{label}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        <CountUp value={value} style={styles.honourValue} />
        <Text style={styles.tileFoot}>{unit}</Text>
      </View>
      {who ? (
        <View style={styles.honourWho}>
          <PlayerAvatar name={who} size={24} />
          <Text style={styles.honourName} numberOfLines={1}>
            {who}
          </Text>
        </View>
      ) : null}
      {sub ? (
        <Text style={styles.tileFoot} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
  return onPress ? (
    <PressableScale scaleTo={0.97} onPress={onPress} wrapStyle={styles.tileWrap} style={{ flex: 1 }} accessibilityLabel={`${label}: ${who ? who + ', ' : ''}${value} ${unit}`}>
      {inner}
    </PressableScale>
  ) : (
    <View style={styles.tileWrap}>{inner}</View>
  );
}

/** A result as a row: the outcome in a badge with the day, who it was against, how it went, and the score. */
function ResultRow({ r, side, i }: { r: TeamResult; side: TeamTheme; i: number }) {
  const win = r.outcome === 'W';
  const loss = r.outcome === 'L';
  return (
    <Rise index={Math.min(i, 8)} step={45}>
      {i > 0 && <View style={[styles.hair, { marginLeft: space.lg + 48 + space.md }]} />}
      <PressableScale scaleTo={0.98} onPress={() => openMatch(r.matchId)} accessibilityLabel={r.result} style={styles.result}>
        <View style={[styles.stub, win ? { backgroundColor: side.accent } : loss ? { backgroundColor: colors.dangerDim } : { backgroundColor: colors.inset }]}>
          <Text style={[styles.stubLetter, win ? { color: side.onAccent } : loss ? { color: colors.danger } : { color: colors.muted }]}>{r.outcome}</Text>
          <Text style={[styles.stubDay, win ? { color: side.onAccent } : loss ? { color: colors.danger } : null]}>{day(r.date)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.vsRow}>
            <TeamCrest name={r.opponent} size={20} />
            <Text style={[styles.rowTitle, { flexShrink: 1 }]} numberOfLines={1}>
              vs {r.opponent}
            </Text>
          </View>
          <Text style={styles.rowSub} numberOfLines={2}>
            {r.result}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.score}>{r.score}</Text>
          <Text style={styles.rowSub}>v {r.against}</Text>
        </View>
      </PressableScale>
    </Rise>
  );
}

export default function TeamScreen() {
  const insets = useSafeAreaInsets();
  const { name: param } = useLocalSearchParams<{ name: string }>();
  const name = String(param ?? '');
  const { matches, savedTeams } = useMatches();
  const { squad } = useSquad();
  const roster = useSquadByName();
  const side = teamTheme(name);
  const t = useMemo(() => teamProfile(matches, name), [matches, name]);
  const playedSeries = useMemo(() => allSeries(matches).some((x) => x.teams.some((n) => n.trim().toLowerCase() === name.trim().toLowerCase())), [matches, name]);
  const table = useMemo(() => strengths(matches, squad), [matches, squad]);
  // Its squad: the usual side under this name, else whoever played for it last.
  const team = savedTeams.find((x) => nameKey(x.name) === nameKey(name)) ?? [...matches].sort((a, b) => b.createdAt - a.createdAt).flatMap((m) => m.teams).find((x) => nameKey(x.name) === nameKey(name));
  const players = (team?.players ?? []).map((p) => ({ p, s: strengthOf(table, p.name), key: keyFor(team!, p) })).sort((a, b) => b.s.power - a.s.power);
  const together = players.length ? sideStrength(players.map((x) => x.s)) : null;
  // Against the other side it plays most.
  const rival = teamNames(matches)
    .filter((x) => nameKey(x) !== nameKey(name))
    .map((x) => ({ x, h: headToHead(matches, name, x) }))
    .sort((a, b) => b.h.played - a.h.played)[0];
  const winPct = t.played ? Math.round((t.won / t.played) * 100) : null;
  const captain = players.find(({ p }) => team?.captain === p.id)?.p;
  const keeper = players.find(({ p }) => team?.keeper === p.id)?.p;
  const form = recentResults(matches, name);

  const tone = ownTeamTheme(name) ?? null;
  const layout = useLayout();
  const { wide, desk } = layout;
  const scrollY = useRef(new Animated.Value(0)).current;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/teams'));

  const squadN = players.length > 0 && (
    <View>
      <SectionLabel right={together?.form != null ? <Text style={[styles.count, tone && { color: tone.ink }]}>Form {together.form.toFixed(1)} together</Text> : undefined}>Squad</SectionLabel>
      <Card style={styles.group}>
        {players.map(({ p, s, key }, i) => {
          const sq = roster.get(nameKey(p.name));
          return (
            <Rise key={p.id} index={Math.min(i, 9)} step={35}>
              {i > 0 && <View style={[styles.hair, { marginLeft: space.lg + 42 + space.md }]} />}
              <PressableScale scaleTo={0.98} onPress={() => openPlayer(key)} style={styles.member} accessibilityLabel={p.name}>
                <PlayerAvatar name={p.name} size={42} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {p.name}
                    {team?.captain === p.id ? <Text style={[styles.mark, { color: side.ink }]}>{'  '}C</Text> : null}
                    {team?.keeper === p.id ? <Text style={styles.mark}>{'  '}WK</Text> : null}
                  </Text>
                  {(sq || s.form != null) && (
                    <View style={styles.subRow}>
                      {sq && <RoleIcon role={sq.role} size={18} />}
                      {sq && <Stars value={Math.max(1, Math.min(5, Math.round(overall(sq))))} size={11} />}
                      {s.form != null && <FormBadge form={s.form} />}
                    </View>
                  )}
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {sq ? `${ROLE_NAME[sq.role]} · ` : ''}Bat {s.bat} · Bowl {s.bowl}
                    {s.guest ? ' · not in the squad' : ''}
                  </Text>
                </View>
                <Icon name="chevron-forward" size={14} color={colors.faint} />
              </PressableScale>
            </Rise>
          );
        })}
      </Card>
    </View>
  );
  const resultsN = t.results.length > 0 && (
    <View>
      <SectionLabel sub="newest first" right={<Text style={styles.count}>{t.results.length}</Text>}>
        Results
      </SectionLabel>
      <Card style={styles.group}>
        {t.results.map((r, i) => (
          <ResultRow key={r.matchId} r={r} side={side} i={i} />
        ))}
      </Card>
    </View>
  );
  const topRuns = t.runs[0];
  const topWk = t.wickets[0];
  const recordsN = (topRuns || topWk || t.highest) && (
    <View>
      <SectionLabel sub="of the side">Records</SectionLabel>
      <View style={styles.bento}>
        {topRuns && <Honour label="Top scorer" value={topRuns.value} unit="runs" who={topRuns.name} onPress={() => openPlayer(topRuns.key)} />}
        {topWk && <Honour label="Top wicket taker" value={topWk.value} unit="wickets" who={topWk.name} onPress={() => openPlayer(topWk.key)} />}
        {t.highest && <Honour label="Highest total" value={t.highest.runs} unit={`/${t.highest.wickets}`} sub={`vs ${t.highest.opponent}`} onPress={() => openMatch(t.highest!.matchId)} />}
        {t.lowest && (
          <PressableScale scaleTo={0.97} onPress={() => openMatch(t.lowest!.matchId)} wrapStyle={styles.tileWrap} style={[styles.tile, { flex: 1 }]} accessibilityLabel={`Lowest total: ${t.lowest.runs} for ${t.lowest.wickets}`}>
            <Text style={styles.tileLabel}>Lowest total</Text>
            <Text style={styles.tileValue}>
              {t.lowest.runs}
              <Text style={styles.tileFoot}>/{t.lowest.wickets}</Text>
            </Text>
          </PressableScale>
        )}
        {t.averageScore !== null && (
          <View style={styles.tileWrap}>
            <View style={[styles.tile, { flex: 1 }]}>
              <Text style={styles.tileLabel}>Average score</Text>
              <Text style={styles.tileValue}>{Math.round(t.averageScore)}</Text>
            </View>
          </View>
        )}
      </View>
    </View>
  );
  const leadersN = (t.runs.length > 0 || t.wickets.length > 0) && (
    <View style={{ gap: space.lg }}>
      <SectionLabel sub="runs, wickets, sixes, catches">Leaders</SectionLabel>
      <Leaders title="Most runs" unit="runs" rows={t.runs} />
      <Leaders title="Most wickets" unit="wickets" rows={t.wickets} />
      <Leaders title="Most sixes" unit="sixes" rows={t.sixes} />
      <Leaders title="Most catches" unit="catches" rows={t.catches} />
    </View>
  );
  const h2hN = rival && rival.h.played > 0 && (
    <View>
      <SectionLabel>Head to head</SectionLabel>
      <PressableScale scaleTo={0.98} onPress={() => router.push({ pathname: '/team/[name]', params: { name: rival.x } })} accessibilityLabel={`Head to head: open ${rival.x}`}>
        <Card style={styles.h2h}>
          <View style={styles.h2hRow}>
            <View style={{ flex: 1, gap: 6 }}>
              <TeamCrest name={t.name} size={40} />
              <CountUp value={rival.h.winsA} style={[styles.h2hWins, { color: side.ink }]} />
              <Text style={styles.rowSub} numberOfLines={1}>
                {t.name}
              </Text>
            </View>
            <Text style={styles.rowSub}>{rival.h.ties ? `${rival.h.ties} drawn or tied` : 'wins'}</Text>
            <View style={{ flex: 1, alignItems: 'flex-end', gap: 6 }}>
              <TeamCrest name={rival.x} size={40} />
              <CountUp value={rival.h.winsB} style={[styles.h2hWins, { color: teamTheme(rival.x).ink }]} />
              <Text style={styles.rowSub} numberOfLines={1}>
                {rival.x}
              </Text>
            </View>
          </View>
          <Tug
            edge={rival.h.winsA + rival.h.winsB ? rival.h.winsA / (rival.h.winsA + rival.h.winsB) : 0.5}
            style={{ height: 10 }}
            leftStyle={{ height: 10, backgroundColor: side.accent, borderTopLeftRadius: 5, borderBottomLeftRadius: 5 }}
            rightStyle={{ height: 10, backgroundColor: teamTheme(rival.x).accent, borderTopRightRadius: 5, borderBottomRightRadius: 5 }}
          />
          <Text style={styles.h2hLine}>
            {rival.h.winsA === rival.h.winsB ? `Level at ${rival.h.winsA} wins each` : `${rival.h.winsA > rival.h.winsB ? t.name : rival.x} lead ${Math.max(rival.h.winsA, rival.h.winsB)} to ${Math.min(rival.h.winsA, rival.h.winsB)}`} in{' '}
            {rival.h.played} {rival.h.played === 1 ? 'match' : 'matches'}
          </Text>
          <View style={styles.h2hOpen}>
            <Text style={[styles.h2hOpenText, { color: teamTheme(rival.x).ink }]} numberOfLines={1}>
              Open {rival.x}
            </Text>
            <Icon name="chevron-forward" size={14} color={teamTheme(rival.x).ink} />
          </View>
        </Card>
      </PressableScale>
    </View>
  );

  const stats: [string, number][] = t.played
    ? [
        ['Played', t.played],
        ['Won', t.won],
        ['Lost', t.lost],
        // Ties and draws too, so they add up to the matches played.
        [t.drawn ? (t.tied ? 'Tied/drawn' : 'Drawn') : 'Tied', t.tied + t.drawn],
        // Once they've played a series: how many they've won.
        ...(playedSeries ? [['Series won', seriesWon(matches, t.name)] as [string, number]] : []),
      ]
    : [];
  const crestSize = wide ? 96 : 72;
  const disc = wide ? 148 : 112;

  // On the flood: the crest in a glass disc, the name huge, the form, then the win rate as the one giant number.
  const heroN = (
    <View style={[styles.hero, wide && styles.heroSplit]}>
      <View style={[{ gap: space.lg }, wide && { flex: 1, minWidth: 0 }]}>
        <PopIn turn={-8}>
          <Glass tone="onColor" style={[styles.crestDisc, { width: disc, height: disc, borderRadius: disc / 2 }]}>
            <TeamCrest name={name} size={crestSize} />
          </Glass>
        </PopIn>
        <View style={styles.metaRow}>
          <MetaPill onTint icon="shield" label="Team" />
          {players.length > 0 && <MetaPill onTint icon="people" label={`${players.length} players`} />}
          {together && <MetaPill onTint icon="speedometer" label={`Strength ${together.power.toFixed(1)}`} />}
        </View>
        <Text style={[styles.name, wide && styles.nameWide]} numberOfLines={2} accessibilityRole="header">
          {t.name}
        </Text>
        {!t.played ? (
          <Text style={styles.noGames}>No matches yet.</Text>
        ) : (
          <View style={styles.form}>
            <FormPills results={form} size={wide ? 32 : 28} />
            {t.streak && t.streak.count > 1 && (
              <Text style={styles.streak}>
                {t.streak.count} {t.streak.outcome === 'W' ? 'wins' : t.streak.outcome === 'L' ? 'losses' : t.streak.outcome === 'D' ? 'draws' : 'ties'} in a row
              </Text>
            )}
          </View>
        )}
        {(captain || keeper) && (
          <View style={styles.leaders}>
            {captain && (
              <View style={styles.who}>
                <PlayerAvatar name={captain.name} size={32} />
                <View>
                  <Text style={styles.whoRole}>Captain</Text>
                  <Text style={styles.whoName} numberOfLines={1}>
                    {captain.name}
                  </Text>
                </View>
              </View>
            )}
            {keeper && (
              <View style={styles.who}>
                <PlayerAvatar name={keeper.name} size={32} />
                <View>
                  <Text style={styles.whoRole}>Keeper</Text>
                  <Text style={styles.whoName} numberOfLines={1}>
                    {keeper.name}
                  </Text>
                </View>
              </View>
            )}
          </View>
        )}
      </View>
      {t.played > 0 && (
        <View style={[{ gap: space.md }, wide && { width: 430 }]}>
          <View style={styles.winRow}>
            <CountUp value={winPct ?? 0} style={styles.winValue} />
            <Text style={styles.winPct}>%</Text>
          </View>
          <Text style={styles.winLabel}>
            Win rate · {t.won} won of {t.played}
          </Text>
          <GrowBar share={(winPct ?? 0) / 100} trackStyle={styles.winTrack} style={styles.winFill} />
          {/* The record as glass tiles: played, won and lost across the top, the rest under them. */}
          <View style={styles.statGrid}>
            {stats.map(([label, value]) => (
              <Glass key={label} tone="onColor" style={[styles.statTile, { flexBasis: stats.length === 4 ? '45%' : '30%' }]}>
                <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
                  {value}
                </Text>
                <Text style={styles.statLabel} numberOfLines={1}>
                  {label}
                </Text>
              </Glass>
            ))}
          </View>
        </View>
      )}
    </View>
  );

  return (
    <PageToneProvider value={tone}>
      <Screen style={{ paddingTop: 0 }}>
        <Animated.ScrollView
          contentContainerStyle={{ paddingHorizontal: wide ? layout.gutter : space.lg, paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.xxl }}
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: Platform.OS !== 'web' })}
        >
          <Flood motif="ajrakh" tint={sideTint(name)} height={insets.top + (t.played ? (wide ? 760 : 1120) : 560)} />
          <Page>
            <View style={styles.topBar}>
              <GlassButton icon="chevron-back" label="Back" onPress={back} />
            </View>
            {heroN}
            {wide ? (
              // A tablet: the squad beside the records, head to head and results. A laptop: squad, records, results.
              <View style={styles.wideCols}>
                <View style={styles.wideCol}>{squadN}</View>
                <View style={styles.wideCol}>
                  {recordsN}
                  {h2hN}
                  {leadersN}
                  {!desk && resultsN}
                </View>
                {desk && <View style={styles.wideCol}>{resultsN}</View>}
              </View>
            ) : (
              <>
                {squadN}
                {resultsN}
                {recordsN}
                {h2hN}
                {leadersN}
              </>
            )}
          </Page>
        </Animated.ScrollView>
        <ScrollEdgeBar y={scrollY} from={wide ? 200 : 300} title={t.name} left={<IconButton icon="chevron-back" label="Back" onPress={back} />} />
      </Screen>
    </PageToneProvider>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', marginBottom: space.lg },

  // The hero, straight on the flood: everything white.
  hero: { gap: space.xl, paddingBottom: space.md },
  heroSplit: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xxl },
  crestDisc: { alignItems: 'center', justifyContent: 'center' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  name: { color: '#FFFFFF', fontSize: 48, lineHeight: 50, ...font.heavy, letterSpacing: -1.8 },
  nameWide: { fontSize: 64, lineHeight: 66, letterSpacing: -2.6 },
  form: { gap: space.sm },
  pills: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pill: { alignItems: 'center', justifyContent: 'center' },
  pillText: { ...font.heavy, ...type.num },
  streak: { color: 'rgba(255,255,255,0.8)', fontSize: 15, ...font.semibold },
  noGames: { color: 'rgba(255,255,255,0.85)', fontSize: 17, ...font.medium, lineHeight: 23, maxWidth: 360 },
  leaders: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xl },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  whoRole: { color: 'rgba(255,255,255,0.75)', fontSize: 13, ...font.regular },
  whoName: { color: '#FFFFFF', fontSize: 17, ...font.semibold },
  winRow: { flexDirection: 'row', alignItems: 'flex-end' },
  winValue: { color: '#FFFFFF', fontSize: 104, lineHeight: 106, ...font.heavy, letterSpacing: -4.2, ...type.num },
  winPct: { color: 'rgba(255,255,255,0.6)', fontSize: 40, lineHeight: 64, ...font.heavy, letterSpacing: -1, marginLeft: 2 },
  winLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 17, ...font.semibold, marginTop: -space.sm },
  winTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  winFill: { height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  statTile: { flexGrow: 1, borderRadius: 20, paddingVertical: space.md, paddingHorizontal: space.lg, gap: 2 },
  statValue: { color: '#FFFFFF', fontSize: 30, lineHeight: 34, ...font.heavy, letterSpacing: -1, ...type.num },
  statLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 13, ...font.medium },

  // The calm body: grouped cards, hairlines inset under the words.
  count: { color: colors.faint, fontSize: 15, ...font.semibold, ...type.num },
  group: { padding: 0, overflow: 'hidden', borderRadius: radius.xl },
  groupHead: { color: colors.muted, fontSize: 15, ...font.semibold, marginBottom: space.sm, paddingHorizontal: 4 },
  hair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  rowTitle: { color: colors.text, fontSize: 17, ...font.semibold },
  rowSub: { color: colors.muted, fontSize: 13, ...font.regular, marginTop: 2 },
  mark: { fontSize: 12, ...font.bold, color: colors.muted },
  subRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 3 },
  member: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, minHeight: 64 },
  leader: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, minHeight: 56 },
  leaderValue: { color: colors.text, fontSize: 20, ...font.bold, ...type.num },
  leaderTop: { fontSize: 22, ...font.heavy },

  result: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg },
  stub: { width: 48, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stubLetter: { fontSize: 20, lineHeight: 22, ...font.heavy },
  stubDay: { color: colors.muted, fontSize: 11, ...font.semibold },
  vsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  score: { color: colors.text, fontSize: 17, ...font.bold, ...type.num },

  bento: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tileWrap: { flexGrow: 1, flexBasis: 150, minWidth: 140 },
  tile: { backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: 6 },
  tileLabel: { color: colors.muted, fontSize: 13, ...font.semibold },
  tileValue: { color: colors.text, fontSize: 36, lineHeight: 42, ...font.heavy, letterSpacing: -1.2, ...type.num },
  tileFoot: { color: colors.faint, fontSize: 13, ...font.medium },
  honour: { flex: 1, gap: 6, padding: space.lg, borderRadius: 24, backgroundColor: colors.goldDim },
  honourTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  honourValue: { color: colors.text, fontSize: 40, lineHeight: 46, ...font.heavy, letterSpacing: -1.4, ...type.num },
  honourWho: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  honourName: { flex: 1, color: colors.text, fontSize: 15, ...font.semibold },

  h2h: { gap: space.md, borderRadius: 24 },
  h2hRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  h2hWins: { fontSize: 52, lineHeight: 56, ...font.heavy, letterSpacing: -2, ...type.num },
  h2hLine: { color: colors.text, fontSize: 17, ...font.semibold, textAlign: 'center' },
  h2hOpen: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-end' },
  h2hOpenText: { fontSize: 15, ...font.semibold },

  wideCols: { flexDirection: 'row', gap: space.lg, alignItems: 'flex-start' },
  wideCol: { flex: 1, minWidth: 0 },
});
