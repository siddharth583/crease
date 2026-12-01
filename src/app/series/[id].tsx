import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerAvatar } from '../../components/Avatar.tsx';
import { Columns, Page, useLayout } from '../../components/layout.tsx';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { OvalGround, SeamDivider } from '../../components/cricket.tsx';
import { MatchTicket, TrophyRace, sideInk } from '../../components/HomeX.tsx';
import { CountUp, Rise, Sheen } from '../../components/motion.tsx';
import { TeamCrest } from '../../components/TeamCrest.tsx';
import { Button, FadeIn, IconButton, PitchStripes, PressableScale, Screen, SectionLabel, Sheet, useToast } from '../../components/ui.tsx';
import { matchState } from '../../engine/engine.ts';
import { careerStats, seriesState, type SeriesState } from '../../engine/stats.ts';
import type { Match } from '../../engine/types.ts';
import { useMatches } from '../../store/matches.tsx';
import { useMatchFiles } from '../../store/useMatchFiles.ts';
import { colors, font, gradients, radius, space, type, hero, edge, ownTeamTheme } from '../../theme.ts';

/**
 * A dot per match of the series: who won it, in the winner's own colour when it has one, or still to play. `onHero`
 * for the dark panel, where the second side's fallback is light rather than the page's ink.
 */
export function SeriesPips({ series, size = 14, onHero }: { series: SeriesState; size?: number; onHero?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {/* Ended early: a pip for each match played, rather than every match the series could have run to. */}
      {(series.ended ? series.matches.map((x) => x.series!.number) : Array.from({ length: series.slots }, (_, i) => i + 1)).map((no, i) => {
        const m = series.matches.find((x) => x.series!.number === no);
        const st = m ? matchState(m) : null;
        const winner = st?.result ? m!.teams.find((t) => t.id === st.winner)?.name ?? 'tie' : null;
        const first = winner && winner.trim().toLowerCase() === series.teams[0].trim().toLowerCase();
        return (
          <View
            key={i}
            style={[
              { width: size, height: size, borderRadius: 3, transform: [{ skewX: '-12deg' }] },
              winner === null
                ? { borderWidth: 1.5, borderColor: onHero ? hero.ink(0.3) : colors.borderHi, borderStyle: m ? 'solid' : 'dashed' }
                : winner === 'tie'
                  ? { backgroundColor: onHero ? hero.faint : colors.faint }
                  : { backgroundColor: ownTeamTheme(winner)?.accent ?? (first ? colors.accent : onHero ? hero.text : colors.text) },
            ]}
          />
        );
      })}
    </View>
  );
}

/** "Siddharth Singh" → "Siddharth S.", so names fit a narrow column. */
const short = (name: string) => {
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
};

function Leaders({ matches }: { matches: Match[] }) {
  const careers = useMemo(() => careerStats(matches), [matches]);
  const runs = [...careers].filter((c) => c.batting.runs > 0).sort((a, b) => b.batting.runs - a.batting.runs).slice(0, 3);
  const wkts = [...careers].filter((c) => c.bowling.wickets > 0).sort((a, b) => b.bowling.wickets - a.bowling.wickets).slice(0, 3);
  const col = (title: string, list: typeof careers, value: (c: (typeof careers)[number]) => number, unit: string) => (
    <View style={styles.leaderCol}>
      <Text style={styles.leaderTitle}>{title}</Text>
      {list.map((c, i) => (
        <PressableScale
          key={c.key}
          scaleTo={0.97}
          onPress={() => router.push({ pathname: '/player/[key]', params: { key: c.key } })}
          style={styles.leaderRow}
        >
          <Text style={[styles.leaderRank, i === 0 && { color: colors.accentInk }]}>{i + 1}</Text>
          <PlayerAvatar name={c.name} size={22} />
          <Text style={styles.leaderName} numberOfLines={1}>
            {short(c.name)}
          </Text>
          <Text style={styles.leaderValue}>
            {value(c)}
            <Text style={styles.leaderUnit}>{unit}</Text>
          </Text>
        </PressableScale>
      ))}
    </View>
  );
  return (
    <View style={styles.leaders}>
      {col('Most runs', runs, (c) => c.batting.runs, 'r')}
      {col('Most wickets', wkts, (c) => c.bowling.wickets, 'w')}
    </View>
  );
}

export default function SeriesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { matches, saveMatch } = useMatches();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { exportSeries } = useMatchFiles(toast.show);
  const [exporting, setExporting] = useState(false);
  const [ending, setEnding] = useState(false);
  const inSeries = matches.filter((m) => m.series?.id === id);
  const layout = useLayout();
  const { wide } = layout;

  const bar = (
    <View style={[styles.header, wide && { paddingHorizontal: 0, paddingTop: space.lg, paddingBottom: space.md }]}>
      <IconButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      {inSeries.length > 0 && <IconButton icon="download-outline" label="Export series" onPress={() => setExporting(true)} />}
    </View>
  );
  // A tablet or laptop: the bar lines up with the page under it.
  const back = wide ? (
    <View style={{ paddingHorizontal: layout.gutter }}>
      <Page>{bar}</Page>
    </View>
  ) : (
    bar
  );
  if (!inSeries.length) {
    return (
      <Screen>
        {back}
        <Text style={styles.missing}>Series not found</Text>
      </Screen>
    );
  }

  const s = seriesState(inSeries);
  const last = s.matches[s.matches.length - 1];
  const live = s.matches.find((m) => !matchState(m).result);
  const mosN = (
    <>
      {s.best && (
        <FadeIn delay={80}>
          <PressableScale
            scaleTo={0.98}
            onPress={() => router.push({ pathname: '/player/[key]', params: { key: s.best!.key } })}
            accessibilityLabel={`${s.over ? 'Man of the Series' : 'Leading for Man of the Series'}: ${s.best.name}`}
            style={styles.mos}
          >
            <LinearGradient pointerEvents="none" colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <OvalGround opacity={0.07} drift={false} />
            <Sheen every={7000} strength={0.07} />
            <View style={styles.mosInner}>
              <View style={styles.mosHead}>
                <Ionicons name="star" size={11} color={colors.gold} />
                <Text style={styles.mosLabel}>{s.over ? 'MAN OF THE SERIES' : 'LEADING FOR MAN OF THE SERIES'}</Text>
                <Ionicons name="star" size={11} color={colors.gold} />
              </View>
              <View style={styles.mosRow}>
                <View style={styles.mosRing}>
                  <PlayerAvatar name={s.best.name} size={56} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.mosName} numberOfLines={2}>
                    {s.best.name}
                  </Text>
                  <Text style={styles.mosLine}>
                    {s.best.team} · {s.best.summary}
                  </Text>
                </View>
              </View>
            </View>
          </PressableScale>
        </FadeIn>
      )}
    </>
  );
  // Ending (or reopening) the series is kept on every match of it, so it travels with any one of them.
  const setEnded = (endedAt: number | undefined) => {
    for (const m of s.matches) saveMatch({ ...m, series: { ...m.series!, endedAt } });
  };
  const [hi, lo] = [Math.max(...s.wins), Math.min(...s.wins)];
  const leadIdx = s.wins[0] > s.wins[1] ? 0 : s.wins[1] > s.wins[0] ? 1 : null;
  // The series award: the trophy to the side that won it.
  const trophy = s.over && s.winner && (
    <FadeIn delay={40}>
      <View style={styles.cup} accessibilityLabel={`Series winners: ${s.winner}, ${hi}–${lo}`}>
        <LinearGradient pointerEvents="none" colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <OvalGround opacity={0.07} drift={false} />
        <Sheen every={6000} strength={0.08} />
        <View style={styles.cupInner}>
          <View style={styles.cupIcon}>
            <Ionicons name="trophy" size={30} color={colors.gold} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={styles.mosLabel}>SERIES WINNERS</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <TeamCrest name={s.winner} size={26} />
              <Text style={styles.cupName} numberOfLines={1}>
                {s.winner}
              </Text>
            </View>
            <Text style={styles.mosLine}>
              Won {hi}–{lo}
              {s.ended ? ` · ended after ${s.played} match${s.played === 1 ? '' : 'es'}` : ` · best of ${s.of}`}
            </Text>
          </View>
        </View>
      </View>
    </FadeIn>
  );
  const leader = s.played === 0 ? null : s.wins[0] === s.wins[1] ? 'Level' : s.wins[0] > s.wins[1] ? s.teams[0] : s.teams[1];

  return (
    <Screen>
      {back}
      <ScrollView contentContainerStyle={{ padding: wide ? layout.gutter : space.lg, paddingTop: 0, paddingBottom: insets.bottom + space.xxl }}>
        <Page>
        {/* A tablet or laptop: the scoreline, what's next and the leaders on the left; the man of the series and every
            match on the right. */}
        <Columns weights={[3, 2]} gap={wide ? space.lg : 0}>
        <View>
        {/* Each column opens on a label, so the scoreline and the right column start level. */}
        {wide && <SectionLabel flush>The series</SectionLabel>}
        <FadeIn>
          <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, wide && { padding: space.xxl }]}>
            <PitchStripes tint="255,255,255" />
            <OvalGround opacity={0.1} />
            <Sheen />
            <View style={styles.eyebrowRow}>
              <Ionicons name="trophy" size={13} color={colors.gold} />
              <Text style={styles.eyebrow}>{s.ended ? `SERIES · ENDED AFTER ${s.played}` : `SERIES · BEST OF ${s.of}`}</Text>
            </View>
            <Text style={[styles.name, wide && { fontSize: 48, lineHeight: 54 }]}>{s.name}</Text>
            <View style={styles.scoreline}>
              {([0, 1] as const).map((i) => (
                <View key={i} style={[styles.side, i === 1 && { alignItems: 'flex-end' }]}>
                  <TeamCrest name={s.teams[i]} size={44} />
                  <CountUp
                    value={s.wins[i]}
                    delay={150 + i * 120}
                    style={[styles.sideScore, s.wins[i] >= s.wins[1 - i] && s.played > 0 && { color: sideInk(s.teams[i], i, true) }]}
                  />
                  <Text style={styles.sideName} numberOfLines={1}>
                    {s.teams[i]}
                  </Text>
                </View>
              ))}
            </View>
            <TrophyRace series={s} onHero />
            <SeamDivider color={hero.ink(0.2)} />
            <View style={styles.statusRow}>
              <SeriesPips series={s} onHero />
              {leader && (
                <Text style={styles.leading} numberOfLines={1}>
                  {leader === 'Level' ? '' : s.over ? 'Won by ' : 'Leading: '}
                  {leader === 'Level' ? 'Level' : leader}
                </Text>
              )}
            </View>
            <Text style={styles.status}>{s.status}</Text>
          </LinearGradient>
        </FadeIn>

        {trophy}
        {!wide && mosN}
        {s.next !== null && (
          <Button
            label={`Play match ${s.next}`}
            icon="play"
            variant={s.clinched ? 'ghost' : 'primary'}
            onPress={() => router.push({ pathname: '/new', params: { rematch: last.id, series: 'next' } })}
            style={{ marginTop: space.lg }}
          />
        )}
        {live && (
          <Button
            label={`Back to match ${live.series!.number}`}
            icon="radio-button-on"
            onPress={() => router.push({ pathname: '/match/[id]', params: { id: live.id } })}
            style={{ marginTop: space.lg }}
          />
        )}
        {s.over && (
          <Button
            label="Start a new series"
            icon="trophy-outline"
            variant={s.ended ? 'primary' : 'ghost'}
            onPress={() => router.push({ pathname: '/new', params: { rematch: last.id, series: 'new' } })}
            style={{ marginTop: space.lg }}
          />
        )}
        {!s.over && !live && s.clinched && (
          <View style={styles.inHand}>
            <Ionicons name="trophy-outline" size={16} color={colors.gold} />
            <Text style={styles.inHandText}>
              {s.clinched} have the {Math.max(...s.wins)} wins they needed. End the series to give them the trophy, or keep playing.
            </Text>
          </View>
        )}
        {!s.over && !live && s.played > 0 && (
          <Button label="End series" icon="flag-outline" variant={s.clinched ? 'primary' : 'ghost'} onPress={() => setEnding(true)} style={{ marginTop: space.sm }} />
        )}
        {s.ended && <Button label="Reopen series" icon="refresh" variant="ghost" onPress={() => setEnded(undefined)} style={{ marginTop: space.sm }} />}

        {s.played > 0 && (
          <>
            <SectionLabel>Series leaders</SectionLabel>
            <Leaders matches={s.matches} />
          </>
        )}
        </View>

        <View>
        {wide && s.best && (
          <>
            <SectionLabel flush>{s.over ? 'Man of the series' : 'Leading the series'}</SectionLabel>
            <View style={{ marginTop: -space.md }}>{mosN}</View>
          </>
        )}
        <SectionLabel flush={wide && !s.best}>Matches</SectionLabel>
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
          {Array.from({ length: s.over ? 0 : s.of - s.matches.length }, (_, i) => (
            <View key={i} style={[styles.match, styles.matchEmpty]}>
              <View style={[styles.matchNo, { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border }]}>
                <Text style={[styles.matchNoText, { color: colors.faint }]}>{s.matches.length + i + 1}</Text>
              </View>
              <Text style={styles.matchTbd}>To play</Text>
            </View>
          ))}
        </View>
        </View>
        </Columns>
        </Page>
      </ScrollView>
      {/* The series as one report; a match's own scorecard is exported from that match. */}
      <Sheet visible={exporting} onClose={() => setExporting(false)} title="Export the series">
        <View style={{ gap: space.md, paddingBottom: space.md }}>
          <Text style={styles.note}>The scoreline, trophy and Man of the Series, every result, and the leading run-scorers and wicket-takers. To export a match's full scorecard, open that match.</Text>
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
  missing: { color: colors.muted, textAlign: 'center', marginTop: space.xxl, fontFamily: font.medium },
  hero: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: hero.line,
    padding: space.xl,
    overflow: 'hidden',
    gap: space.md,
  },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrow: { ...type.label, color: colors.gold },
  name: { fontFamily: font.posterBlack, fontSize: 34, lineHeight: 38, color: hero.text },
  scoreline: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, marginTop: space.sm },
  side: { flex: 1, gap: 2 },
  sideScore: { fontFamily: font.posterBlack, fontSize: 79, lineHeight: 88, color: hero.muted, ...type.num },
  sideName: { fontFamily: font.poster, fontSize: 15, color: hero.muted },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  leading: { flexShrink: 1, color: colors.gold, fontFamily: font.bold, fontSize: 12 },
  status: { fontFamily: font.poster, fontSize: 18, color: hero.text },
  // Man of the Series: an honours-board plaque, brass on the deep green.
  mos: { borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.gold, marginTop: space.md, overflow: 'hidden' },
  mosInner: { margin: 5, borderRadius: radius.lg - 5, borderWidth: 1, borderColor: hero.ink(0.12), padding: space.lg, gap: space.md },
  mosHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  mosLabel: { ...type.label, fontSize: 10, color: colors.gold },
  mosRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  mosRing: { padding: 3, borderRadius: 40, borderWidth: 2, borderColor: colors.gold },
  mosName: { fontFamily: font.posterBlack, fontSize: 25, lineHeight: 28, color: hero.text },
  mosLine: { fontFamily: font.semibold, fontSize: 13, color: hero.muted, marginTop: 2 },
  cup: { borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.gold, marginTop: space.md, overflow: 'hidden' },
  cupInner: { margin: 5, borderRadius: radius.lg - 5, borderWidth: 1, borderColor: hero.ink(0.12), padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  cupIcon: { width: 60, height: 60, borderRadius: 30, borderWidth: 2, borderColor: colors.gold, alignItems: 'center', justifyContent: 'center', backgroundColor: hero.ink(0.06) },
  cupName: { flexShrink: 1, fontFamily: font.posterBlack, fontSize: 25, lineHeight: 30, color: hero.text },
  inHand: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.gold, backgroundColor: colors.goldDim },
  inHandText: { flex: 1, color: colors.text, fontSize: 13, fontFamily: font.semibold, lineHeight: 18 },
  note: { color: colors.muted, fontSize: 13, fontFamily: font.regular, lineHeight: 19 },
  leaders: { flexDirection: 'row', gap: space.sm },
  leaderCol: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    gap: 6,
    ...edge,
  },
  leaderTitle: { ...type.label, fontSize: 10, color: colors.muted, marginBottom: 2 },
  leaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  leaderRank: { fontFamily: font.posterBlack, fontSize: 18, color: colors.faint, width: 14 },
  leaderName: { flex: 1, color: colors.text, fontSize: 13, fontFamily: font.bold },
  leaderValue: { fontFamily: font.posterBlack, fontSize: 16, color: colors.text, ...type.num },
  leaderUnit: { fontFamily: font.poster, fontSize: 13, color: colors.faint },
  match: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.md },
  matchEmpty: { backgroundColor: 'transparent', borderStyle: 'dashed' },
  matchNo: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.surfaceHi, alignItems: 'center', justifyContent: 'center' },
  matchNoText: { fontFamily: font.posterBlack, fontSize: 20, color: colors.text },
  matchTbd: { color: colors.faint, fontSize: 14, fontFamily: font.bold },
});
