import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useMemo, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerAvatar } from '../../components/Avatar.tsx';
import { AFTER_FLOOD, Flood, Glass, ScrollEdgeBar, useFloodEdge, FloodZone, HeroCard } from '../../components/Glass.tsx';
import { Columns, Page, useLayout } from '../../components/layout.tsx';
import { Icon, type IconName } from '../../components/Icon.tsx';
import { MatchTicket, SeriesRace } from '../../components/HomeX.tsx';
import { CountUp, Rise } from '../../components/motion.tsx';
import { TeamCrest } from '../../components/TeamCrest.tsx';
import { BigTitle, Button, FadeIn, IconButton, MetaPill, PressableScale, Screen, SectionLabel, Sheet, StatRow, useToast } from '../../components/ui.tsx';
import { Motif } from '../../components/Motif.tsx';
import { matchState } from '../../engine/engine.ts';
import { careerStats, COMMON_TEAM, seriesState } from '../../engine/stats.ts';
import type { Match } from '../../engine/types.ts';
import { useMatches } from '../../store/matches.tsx';
import { useMatchFiles } from '../../store/useMatchFiles.ts';
import { colors, font, hero, radius, space, type, FIELD } from '../../theme.ts';

/** "Siddharth Singh" → "Siddharth S.", so names fit a narrow column. */
const short = (name: string) => {
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
};



/** The leading run-scorers and wicket-takers, side by side as two grouped lists. */
function Leaders({ matches }: { matches: Match[] }) {
  const careers = useMemo(() => careerStats(matches), [matches]);
  // Side by side where there's room for a whole name; one under the other on a phone.
  const { wide } = useLayout();
  const runs = [...careers].filter((c) => c.batting.runs > 0).sort((a, b) => b.batting.runs - a.batting.runs).slice(0, 3);
  const wkts = [...careers].filter((c) => c.bowling.wickets > 0).sort((a, b) => b.bowling.wickets - a.bowling.wickets).slice(0, 3);
  const col = (title: string, list: typeof careers, value: (c: (typeof careers)[number]) => number, unit: [string, string]) => (
    <View style={styles.leaderCol}>
      <Text style={styles.leaderTitle}>{title}</Text>
      {list.map((c, i) => (
        <Fragment key={c.key}>
          {i > 0 && <View style={styles.leaderHair} />}
          <PressableScale scaleTo={0.97} onPress={() => router.push({ pathname: '/player/[key]', params: { key: c.key } })} style={styles.leaderRow}>
            <PlayerAvatar name={c.name} size={28} />
            <Text style={styles.leaderName} numberOfLines={1}>
              {wide ? short(c.name) : c.name}
            </Text>
            <Text style={[styles.leaderValue, i === 0 && unit[0] === 'wkt' && { color: colors.danger }]}>
              {value(c)}
              <Text style={styles.leaderUnit}> {value(c) === 1 ? unit[0] : unit[1]}</Text>
            </Text>
          </PressableScale>
        </Fragment>
      ))}
    </View>
  );
  return (
    <View style={[styles.leaders, !wide && { flexDirection: 'column' }]}>
      {col('Most runs', runs, (c) => c.batting.runs, ['run', 'runs'])}
      {col('Most wickets', wkts, (c) => c.bowling.wickets, ['wkt', 'wkts'])}
    </View>
  );
}

/** A round glass button on the flood: back, export. */
function FloodButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <PressableScale accessibilityLabel={label} scaleTo={0.9} hitSlop={6} onPress={onPress}>
      <Glass tone="onColor" style={styles.floodButton}>
        <Icon name={icon} size={20} color="#FFFFFF" />
      </Glass>
    </PressableScale>
  );
}

export default function SeriesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { matches, saveMatch } = useMatches();
  const insets = useSafeAreaInsets();
  const edge = useFloodEdge(insets.top + 720);
  const toast = useToast();
  const { exportSeries } = useMatchFiles(toast.show);
  const [exporting, setExporting] = useState(false);
  const [ending, setEnding] = useState(false);
  const inSeries = matches.filter((m) => m.series?.id === id);
  const layout = useLayout();
  const { wide } = layout;
  const scrollY = useRef(new Animated.Value(0)).current;
  const [scrolled, setScrolled] = useState(false);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!inSeries.length) {
    return (
      <Screen>
        <View style={styles.header}>
          <IconButton icon="chevron-back" label="Back" onPress={back} />
        </View>
        <View style={styles.missingWrap}>
          <Icon name="trophy-outline" size={36} color={colors.faint} style={{ alignSelf: 'center' }} />
          <Text style={styles.missingTitle}>Series not found</Text>
          <Text style={styles.missing}>Its matches may have been deleted.</Text>
          <Button label="Home" icon="home" onPress={() => router.replace('/')} />
        </View>
      </Screen>
    );
  }

  const s = seriesState(inSeries);
  const last = s.matches[s.matches.length - 1];
  const live = s.matches.find((m) => !matchState(m).result);
  // Ending (or reopening) the series is kept on every match of it, so it travels with any one of them.
  const setEnded = (endedAt: number | undefined) => {
    for (const m of s.matches) saveMatch({ ...m, series: { ...m.series!, endedAt } });
  };
  const [hi, lo] = [Math.max(...s.wins), Math.min(...s.wins)];
  const leadIdx = s.wins[0] > s.wins[1] ? 0 : s.wins[1] > s.wins[0] ? 1 : null;
  // The page wears the app's own colours; team colours are for team and player pages.
  const tint = FIELD;

  // Every way on, in the order they matter. The first that's the main thing to do is the white pill on the flood.
  const actions: { key: string; label: string; icon: IconName; primary: boolean; onPress: () => void }[] = [];
  if (live)
    actions.push({ key: 'live', label: `Back to match ${live.series!.number}`, icon: 'radio-button-on', primary: true, onPress: () => router.push({ pathname: '/match/[id]', params: { id: live.id } }) });
  // While one of its matches is being played, the way on is back to that match, not a new one.
  if (s.next !== null && !live)
    actions.push({ key: 'next', label: `Play match ${s.next}`, icon: 'play', primary: !s.clinched, onPress: () => router.push({ pathname: '/new', params: { rematch: last.id, series: 'next' } }) });
  if (s.over)
    actions.push({ key: 'new', label: 'Start a new series', icon: 'trophy-outline', primary: s.ended, onPress: () => router.push({ pathname: '/new', params: { rematch: last.id, series: 'new' } }) });
  if (!s.over && !live && s.played > 0) actions.push({ key: 'end', label: 'End series', icon: 'flag-outline', primary: Boolean(s.clinched), onPress: () => setEnding(true) });
  if (s.ended) actions.push({ key: 'reopen', label: 'Reopen series', icon: 'refresh', primary: false, onPress: () => setEnded(undefined) });
  const main = actions.find((a) => a.primary);
  const rest = actions.filter((a) => a !== main);
  // The other actions (and the note that the trophy's in hand), first on the page under the hero when there are any.
  const hasActions = rest.length > 0 || Boolean(!s.over && !live && s.clinched);

  const order: [0 | 1, 0 | 1] = leadIdx === 1 ? [1, 0] : [0, 1];
  const side = (i: 0 | 1) => (
    <View style={[styles.side, leadIdx === 1 - i && { opacity: 0.74 }]}>
      <Glass tone="onColor" style={styles.crestDisc}>
        <TeamCrest name={s.teams[i]} size={44} />
      </Glass>
      <Text style={styles.sideName} numberOfLines={2}>
        {s.teams[i]}
      </Text>
    </View>
  );
  const heroBlock = (
    <View style={[styles.hero, { paddingTop: insets.top + space.sm }]}>
      <View style={styles.topBar}>
        <FloodButton icon="chevron-back" label="Back" onPress={back} />
        <View style={{ flex: 1 }} />
        <FloodButton icon="download-outline" label="Export series" onPress={() => setExporting(true)} />
      </View>
      <BigTitle onTint title={s.name} style={wide ? { maxWidth: 720 } : undefined} />
      <View style={styles.pills}>
        <MetaPill onTint icon="trophy" label={s.ended ? `Ended after ${s.played}` : `Best of ${s.of}`} />
        {s.ties > 0 && <MetaPill onTint label={`${s.ties} tied`} />}
      </View>

      {/* The series score, giant, between the two sides' crests: the side ahead first, so it reads as the title does. */}
      <View style={styles.scoreline} accessibilityLabel={`${s.teams[0]} ${s.wins[0]}, ${s.teams[1]} ${s.wins[1]}`}>
        {side(order[0])}
        <Text style={[styles.bigScore, wide && styles.bigScoreWide, { flex: 1, minWidth: 0 }]} numberOfLines={1} adjustsFontSizeToFit>
          <CountUp value={s.wins[order[0]]} style={[styles.bigScore, wide && styles.bigScoreWide]} />
          <Text style={styles.dash}>–</Text>
          <CountUp value={s.wins[order[1]]} style={[styles.bigScore, wide && styles.bigScoreWide, leadIdx !== null && styles.trailing]} />
        </Text>
        {side(order[1])}
      </View>

      {/* The race to the trophy and a pip per match, on a pane of glass. */}
      <HeroCard>
        <SeriesRace series={s} />
      </HeroCard>

      {main && (
        <PressableScale scaleTo={0.97} accessibilityLabel={main.label} onPress={main.onPress} style={styles.heroGo}>
          <Icon name={main.icon} size={17} color="#000000" />
          <Text style={styles.heroGoText}>{main.label}</Text>
        </PressableScale>
      )}
    </View>
  );

  // The honours: Man of the Series as one card of its own (photo ringed in gold, the name big, their numbers in a row
  // over a faint rosette), and once it's over, the winners under it. What's next is the button up top, not repeated.
  const mosStats = (s.best?.summary ?? '')
    .split(' · ')
    .map((part) => /^(\S+)\s+(.+)$/.exec(part))
    .filter((m): m is RegExpExecArray => Boolean(m))
    .map((m) => ({ value: m[1]!, label: m[2]!.charAt(0).toUpperCase() + m[2]!.slice(1) }));
  const bento = (
    <View style={styles.bento}>
      {s.best && (
        <PressableScale
          scaleTo={0.98}
          onPress={() => router.push({ pathname: '/player/[key]', params: { key: s.best!.key } })}
          accessibilityLabel={`${s.over ? 'Man of the Series' : 'Leading for Man of the Series'}: ${s.best.name}, ${s.best.summary}`}
          style={styles.mos}
        >
          <Motif kind="rays" color={colors.gold} opacity={0.05} />
          <View style={styles.mosTop}>
            <View>
              <View style={styles.mosRing}>
                <PlayerAvatar name={s.best.name} size={72} />
              </View>
              <View style={styles.crown}>
                <Icon name="crown" size={14} color={colors.gold} />
              </View>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Text style={styles.mosEyebrow}>MAN OF THE SERIES</Text>
              <Text style={styles.mosName} numberOfLines={2}>
                {s.best.name}
              </Text>
              {s.best.team !== COMMON_TEAM && (
                <View style={styles.winnerRow}>
                  <TeamCrest name={s.best.team} size={18} />
                  <Text style={styles.mosTeam} numberOfLines={1}>
                    {s.best.team}
                  </Text>
                </View>
              )}
            </View>
            <Icon name="chevron-forward" size={18} color={colors.faint} />
          </View>
          {mosStats.length > 0 && (
            <>
              <View style={styles.mosRule} />
              <StatRow size={24} items={mosStats} />
            </>
          )}
        </PressableScale>
      )}
      {s.over && s.winner && (
        <View style={styles.winnersCard} accessibilityLabel={`Series winners: ${s.winner}, ${hi}–${lo}`}>
          <View style={styles.rcCupSmall}>
            <Icon name="trophy" size={18} color={colors.gold} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.mosEyebrow}>SERIES WINNERS</Text>
            <View style={styles.winnerRow}>
              <TeamCrest name={s.winner} size={22} />
              <Text style={styles.tileName} numberOfLines={1}>
                {s.winner}
              </Text>
            </View>
          </View>
          <Text style={styles.winnersScore}>
            {hi}–{lo}
          </Text>
        </View>
      )}
    </View>
  );

  const toPlay = s.over ? 0 : Math.max(0, s.of - s.matches.length);
  const matchList = (
    <View>
      <SectionLabel flush={wide}>
        Matches
      </SectionLabel>
      <Text style={styles.when} accessibilityRole="header">
        Played · {s.matches.length}
      </Text>
      <View style={{ gap: space.sm }}>
        {s.matches.map((m, i) => {
          const st = matchState(m);
          return (
            <Rise key={m.id} index={i}>
              <MatchTicket
                match={m}
                label={`Match ${m.series!.number} of ${s.of} · ${new Date(m.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`}
                accessibilityLabel={`Match ${m.series!.number}: ${st.result ?? 'in progress'}`}
                onPress={() => router.push(st.result ? { pathname: '/match/[id]/scorecard', params: { id: m.id } } : { pathname: '/match/[id]', params: { id: m.id } })}
              />
            </Rise>
          );
        })}
      </View>
      {toPlay > 0 && (
        <>
          <Text style={[styles.when, { marginTop: space.lg }]} accessibilityRole="header">
            To play · {toPlay}
          </Text>
          <View style={styles.group}>
            {Array.from({ length: toPlay }, (_, i) => (
              <Fragment key={i}>
                {i > 0 && <View style={styles.groupHair} />}
                <View style={styles.match}>
                  <View style={styles.matchNo}>
                    <Text style={styles.matchNoText}>{s.matches.length + i + 1}</Text>
                  </View>
                  <Text style={styles.matchTbd}>Match {s.matches.length + i + 1}</Text>
                  <Text style={styles.matchSoon}>To play</Text>
                </View>
              </Fragment>
            ))}
          </View>
        </>
      )}
    </View>
  );

  return (
    <Screen style={{ paddingTop: 0 }}>
      <Animated.ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + space.xxl }}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: Platform.OS !== 'web',
          listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => setScrolled(e.nativeEvent.contentOffset.y > 140),
        })}
      >
        <Flood motif="trophy" tint={tint} height={edge.height} fade={edge.fade} />
        {/* The hero is measured on its own, so the flood fades out just under it and the honours start on the page. */}
        <FloodZone tint={tint} onLayout={edge.onLayout} style={{ paddingHorizontal: wide ? layout.gutter : space.lg }}>
          <Page>{heroBlock}</Page>
        </FloodZone>
        <View style={{ paddingHorizontal: wide ? layout.gutter : space.lg, marginTop: AFTER_FLOOD }}>
          <Page>
            {/* A tablet or laptop: the honours, what to do and the leaders on the left; every match on the right. */}
            <Columns weights={[3, 2]} gap={wide ? space.lg : 0}>
              <View>
                {hasActions && (
                  <FadeIn style={{ gap: space.sm }}>
                    {!s.over && !live && s.clinched && (
                      <View style={styles.inHand}>
                        <Icon name="trophy-outline" size={16} color={colors.gold} />
                        <Text style={styles.inHandText}>
                          {s.clinched} have the wins they need. End the series to award the trophy.
                        </Text>
                      </View>
                    )}
                    {rest.map((a) => (
                      <Button key={a.key} label={a.label} icon={a.icon} variant={a.primary ? 'primary' : 'ghost'} onPress={a.onPress} />
                    ))}
                  </FadeIn>
                )}
                <SectionLabel flush={!hasActions} sub={s.over ? 'final' : 'so far'}>
                  Honours
                </SectionLabel>
                <FadeIn delay={80}>{bento}</FadeIn>
                {s.played > 0 && (
                  <>
                    <SectionLabel sub="this series">Leaders</SectionLabel>
                    <Leaders matches={s.matches} />
                  </>
                )}
              </View>
              {matchList}
            </Columns>
          </Page>
        </View>
      </Animated.ScrollView>
      <ScrollEdgeBar
        y={scrollY}
        from={140}
        title={s.name}
        left={scrolled ? <IconButton icon="chevron-back" label="Back" onPress={back} /> : null}
        right={scrolled ? <IconButton icon="download-outline" label="Export series" onPress={() => setExporting(true)} /> : null}
      />
      {/* The series as one report; a match's own scorecard is exported from that match. */}
      <Sheet visible={exporting} onClose={() => setExporting(false)} title="Export the series">
        <View style={{ gap: space.md, paddingBottom: space.md }}>
          <Text style={styles.note}>Scoreline, results and leaders.</Text>
          {([
            ['pdf', 'document-text', 'PDF report'],
            ['image', 'image', 'Picture'],
          ] as const).map(([format, icon, label], i) => (
            <Button
              key={format}
              label={label}
              icon={icon}
              variant={i === 0 ? 'primary' : 'ghost'}
              onPress={() => {
                setExporting(false);
                exportSeries(format, inSeries);
              }}
            />
          ))}
        </View>
      </Sheet>
      <Sheet visible={ending} onClose={() => setEnding(false)} title="End the series?">
        <View style={{ gap: space.md, paddingBottom: space.md }}>
          <Text style={styles.note}>
            {leadIdx !== null
              ? `${s.teams[leadIdx]} lead ${hi}–${lo}, so they win the series and Man of the Series is settled.`
              : `It's level ${hi}–${lo}, so the series is drawn and Man of the Series is settled.`}{' '}
            You can reopen it later.
          </Text>
          <Button
            label={leadIdx !== null ? `End it: ${s.teams[leadIdx]} win` : 'End it as a draw'}
            icon="trophy"
            onPress={() => {
              setEnding(false);
              setEnded(Date.now());
              toast.show(leadIdx !== null ? `${s.teams[leadIdx]} win the series ${hi}–${lo}` : `Series drawn ${hi}–${lo}`, 'success');
            }}
          />
          <Button variant="ghost" label="Cancel" onPress={() => setEnding(false)} />
        </View>
      </Sheet>
      {toast.element}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingVertical: space.sm },
  missing: { color: colors.muted, textAlign: 'center', fontSize: 15, ...font.regular, marginBottom: space.md },
  missingWrap: { flex: 1, justifyContent: 'center', gap: space.md, padding: space.xl },
  missingTitle: { color: colors.text, fontSize: 22, ...font.bold, textAlign: 'center' },

  // The hero on the flood: white type, glass on the colours, one white pill.
  hero: { gap: space.xl, paddingBottom: space.sm },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  floodButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: -space.sm },
  scoreline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs },
  side: { width: 84, alignItems: 'center', gap: space.sm },
  crestDisc: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  sideName: { color: '#FFFFFF', fontSize: 15, lineHeight: 19, ...font.bold, textAlign: 'center' },
  bigScore: { color: '#FFFFFF', fontSize: 84, lineHeight: 92, letterSpacing: -3.4, ...font.heavy, ...type.num, textAlign: 'center' },
  bigScoreWide: { fontSize: 112, lineHeight: 120, letterSpacing: -4.5 },
  trailing: { color: 'rgba(255,255,255,0.6)' },
  dash: { color: 'rgba(255,255,255,0.45)' },
  racePane: { borderRadius: 24, padding: space.lg, gap: space.md },
  raceHair: { height: StyleSheet.hairlineWidth, backgroundColor: hero.line },
  heroGo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 56, borderRadius: radius.pill, backgroundColor: '#FFFFFF', boxShadow: '0px 10px 30px rgba(0,0,0,0.25)' },
  heroGoText: { color: '#000000', ...font.semibold, fontSize: 17 },

  inHand: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.goldDim },
  inHandText: { flex: 1, color: colors.text, fontSize: 13, ...font.medium, lineHeight: 18 },
  note: { color: colors.muted, fontSize: 13, ...font.regular, lineHeight: 19 },

  // The honours as bento tiles.
  bento: { gap: space.sm },
  bentoRow: { flexDirection: 'row', gap: space.sm },
  bentoCol: { flex: 1, gap: space.sm },
  tile: { backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: 6, justifyContent: 'center' },
  tileTall: { flex: 1, minHeight: 236, justifyContent: 'flex-start' },
  tileGold: { backgroundColor: colors.goldDim },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileLabel: { color: colors.muted, fontSize: 13, ...font.semibold },
  tileName: { flexShrink: 1, color: colors.text, fontSize: 17, lineHeight: 21, ...font.bold },
  tileBig: { color: colors.text, fontSize: 36, lineHeight: 42, letterSpacing: -1.2, ...font.heavy, ...type.num },
  tileOf: { color: colors.faint, fontSize: 15, letterSpacing: 0, ...font.semibold },
  tileFoot: { color: colors.faint, fontSize: 13, ...font.medium },
  mos: { backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: space.lg, overflow: 'hidden' },
  mosTop: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  mosRing: { padding: 3, borderRadius: 42, borderWidth: 2.5, borderColor: colors.gold },
  mosEyebrow: { color: colors.gold, fontSize: 11, letterSpacing: 0.8, ...font.bold },
  mosTeam: { color: colors.muted, fontSize: 15, ...font.medium, flexShrink: 1 },
  mosRule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  winnersCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: 24, padding: space.lg },
  rcCupSmall: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.goldDim },
  winnersScore: { color: colors.text, fontSize: 28, letterSpacing: -0.8, ...font.heavy, ...type.num },
  winnerRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  mosName: { color: colors.text, fontSize: 24, lineHeight: 28, letterSpacing: -0.5, ...font.heavy },
  crown: { position: 'absolute', right: -4, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },

  // Leaders: two grouped lists.
  leaders: { flexDirection: 'row', gap: space.sm },
  leaderCol: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.xl, paddingHorizontal: space.md, paddingVertical: space.md },
  leaderTitle: { color: colors.muted, fontSize: 13, ...font.semibold, marginBottom: 4 },
  leaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  leaderHair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 36 },
  leaderName: { flex: 1, color: colors.text, fontSize: 15, ...font.semibold },
  leaderValue: { ...font.bold, fontSize: 17, color: colors.text, ...type.num },
  leaderUnit: { ...font.medium, fontSize: 13, color: colors.faint },

  // Matches, grouped: those played as tickets, those to come as one quiet list.
  when: { color: colors.muted, fontSize: 15, ...font.semibold, marginBottom: space.sm, paddingHorizontal: 2 },
  group: { backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden' },
  groupHair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 64 },
  match: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 60 },
  matchNo: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' },
  matchNoText: { ...font.bold, fontSize: 15, color: colors.faint, ...type.num },
  matchTbd: { flex: 1, color: colors.text, fontSize: 17, ...font.semibold },
  matchSoon: { color: colors.faint, fontSize: 13, ...font.medium },
});
