import { Icon } from '../../components/Icon.tsx';
import { router } from 'expo-router';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Motif } from '../../components/Motif.tsx';
import { AFTER_FLOOD, Flood, Glass, ScrollEdgeBar, GlassButton, useFloodEdge, FloodZone } from '../../components/Glass.tsx';
import { Columns, Page, useLayout, widePad } from '../../components/layout.tsx';
import { LinearGradient } from 'expo-linear-gradient';
import { GrowBar, Pulse, Rise, Ticker } from '../../components/motion.tsx';
import { ShareCardSheet } from '../../components/ShareCard.tsx';
import { BigTitle, Button, Chip, FadeIn, IconButton, MetaPill, PressableScale, Screen, SectionLabel, Sheet, StatRow, useToast, WideHead } from '../../components/ui.tsx';
import { sampleSeason } from '../../demo/sampleSeason.ts';
import { matchState, oversText } from '../../engine/engine.ts';
import { allSeries, careerStats, type SeriesState } from '../../engine/stats.ts';
import type { Match } from '../../engine/types.ts';
import { useMatches } from '../../store/matches.tsx';
import { useMatchFiles } from '../../store/useMatchFiles.ts';
import { useAccess, useClubSync } from '../../store/sync.tsx';
import { PlayerAvatar } from '../../components/Avatar.tsx';
import { usePrefs } from '../../store/prefs.ts';
import { colors, font, isDay, ownTeamTheme, radius, space, type, FIELD } from '../../theme.ts';
import { AppMark } from '../../components/AppMark.tsx';
import { TeamCrest } from '../../components/TeamCrest.tsx';
import { MatchTicket, SeriesTrack, sideText } from '../../components/HomeX.tsx';

const openMatch = (m: Match, live: boolean) =>
  router.push(live ? { pathname: '/match/[id]', params: { id: m.id } } : { pathname: '/match/[id]/scorecard', params: { id: m.id } });

/** An unfinished match nobody has touched for this long was left, not paused: it's no longer shown as live. */
const STALE_AFTER = 12 * 3_600_000;
const isStale = (m: Match, now: number) => now - (m.updatedAt ?? m.createdAt) > STALE_AFTER;

/**
 * A hero's frame. `bare` when it sits straight on the page's flood (the first one), else its own rounded panel in the
 * sides' colours (a second live match further down).
 */
function HeroShell({ bare, tint, children }: { bare?: boolean; tint: [string, string]; children: ReactNode }) {
  if (bare) return <View style={styles.heroBare}>{children}</View>;
  return (
    <LinearGradient colors={tint} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.25)']} style={StyleSheet.absoluteFill} />
      {children}
    </LinearGradient>
  );
}

/** On a wide screen there's no flood, so the first hero brings its own: a rounded panel in the same colours. */
function HeroFrame({ panel, tint, children }: { panel: boolean; tint: [string, string]; children: ReactNode }) {
  if (!panel || !children) return <>{children}</>;
  return (
    <LinearGradient colors={tint} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.25)']} style={StyleSheet.absoluteFill} />
      {children}
    </LinearGradient>
  );
}

/** The match on right now leads the screen in its sides' colours: the score big, the state of play under it, one tap to score. */
function LiveHero({ match, bare }: { match: Match; bare?: boolean }) {
  const access = useAccess();
  // Viewers follow along; only editors score.
  const go = access.score ? (matchState(match).result ? 'Confirm the result' : 'Score ball by ball') : 'Watch live';
  const state = matchState(match);
  const s = state.innings[state.current];
  const batted = match.innings[state.current].events.length > 0;
  const need = s.target !== null ? Math.max(s.target - s.runs, 0) : null;
  const left = s.maxBalls - s.legalBalls;
  const rr = s.legalBalls ? (s.runs * 6) / s.legalBalls : 0;
  const line = state.result ? `${state.result} · to confirm` : !batted ? 'Ready to start' : null;
  return (
    <PressableScale scaleTo={0.985} onPress={() => openMatch(match, true)} accessibilityLabel={`Live: ${s.battingTeam.name} ${s.runs} for ${s.wickets}. ${access.score ? 'Open scoring' : 'Watch'}`}>
      <HeroShell bare={bare} tint={FIELD}>
        <View style={styles.pills}>
          <View style={styles.livePill}>
            <Pulse color="#FFFFFF" size={6} />
            <Text style={styles.livePillText}>Live</Text>
          </View>
          <MetaPill onTint label={`Innings ${state.current + 1} · ${match.rules.overs} overs`} />
        </View>
        <View style={styles.liveTeamRow}>
          <TeamCrest name={s.battingTeam.name} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroTeam} numberOfLines={1}>
              {s.battingTeam.name}
            </Text>
            <Text style={styles.heroVs} numberOfLines={1}>
              vs {s.bowlingTeam.name}
            </Text>
          </View>
        </View>
        <View style={styles.liveScoreRow}>
          <Ticker value={batted ? s.runs : 0} style={styles.liveScore} lineHeight={112} />
          <Text style={styles.liveWkts}>/{batted ? s.wickets : 0}</Text>
        </View>
        <GrowBar share={s.maxBalls ? s.legalBalls / s.maxBalls : 0} trackStyle={styles.liveTrack} style={styles.liveFill} delay={300} />
        {line ? (
          <Text style={styles.heroLine} numberOfLines={2}>
            {line}
          </Text>
        ) : (
          <Glass tone="onColor" style={styles.heroGlass}>
            <StatRow
              onTint
              size={22}
              items={[
                { value: oversText(s.legalBalls), unit: ` / ${match.rules.overs}`, label: 'Overs' },
                { value: rr.toFixed(1), label: 'Run rate' },
                need !== null
                  ? { value: String(need), unit: ` off ${left}`, label: 'To win' }
                  : { value: String(Math.round(rr * match.rules.overs)), label: 'On course for' },
              ]}
            />
          </Glass>
        )}
        <View style={styles.heroGo}>
          <Text style={styles.heroGoText}>{go}</Text>
          <Icon name={access.score ? 'arrow-forward' : 'eye-outline'} size={17} color="#000000" />
        </View>
      </HeroShell>
    </PressableScale>
  );
}

/** No matches yet: the big welcome, and the way to the first toss. */
function PosterHero() {
  const access = useAccess();
  const { canRequest } = useClubSync();
  return (
    <View style={styles.heroBare}>
      <Text style={styles.posterBody}>
        {access.score || access.loading
          ? 'Every ball. Every player’s numbers.'
          : 'Matches show here live.'}
      </Text>
      {/* While access is still being worked out, no prompt at all: it would only flicker. */}
      {access.loading ? null : access.score ? (
        <Button label="Start a match" icon="play" onPress={() => router.push('/new')} style={{ marginTop: space.xl }} />
      ) : (
        canRequest && <Button label="Get editor access to score" icon="person-outline" onPress={() => router.push('/profile')} style={{ marginTop: space.xl }} />
      )}
    </View>
  );
}

/**
 * Matches already played and none on: the next fixture, in the two sides' colours, facing off. The white pill plays
 * the same again (the + by the tabs starts a different one).
 */
function FixtureHero({ last, series }: { last: Match; series?: SeriesState }) {
  const [a, b] = last.teams;
  // In a series still being played, the pill plays its next match (and counts it); otherwise a rematch.
  const nextNo = series && !series.over && series.next ? series.next : null;
  const go = nextNo ? `Play match ${nextNo}` : 'Rematch';
  return (
    <PressableScale
      scaleTo={0.985}
      accessibilityLabel={nextNo ? `Play match ${nextNo} of ${series!.name}: ${a.name} vs ${b.name}` : `Rematch: ${a.name} vs ${b.name}, same sides and rules`}
      onPress={() => router.push({ pathname: '/new', params: nextNo ? { rematch: last.id, series: 'next' } : { rematch: last.id } })}
    >
      <View style={styles.heroBare}>
        <View style={styles.pills}>
          {nextNo && <MetaPill onTint icon="trophy" label={series!.name} />}
          <MetaPill onTint icon="time-outline" label={`${last.rules.overs} overs`} />
        </View>
        <View style={styles.faceOff}>
          <View style={styles.side}>
            <Glass tone="onColor" style={styles.crestDisc}>
              <TeamCrest name={a.name} size={64} />
            </Glass>
            <Text style={styles.sideName} numberOfLines={2}>
              {a.name}
            </Text>
          </View>
          <Text style={styles.vsText}>VS</Text>
          <View style={styles.side}>
            <Glass tone="onColor" style={styles.crestDisc}>
              <TeamCrest name={b.name} size={64} />
            </Glass>
            <Text style={styles.sideName} numberOfLines={2}>
              {b.name}
            </Text>
          </View>
        </View>
        <View style={styles.heroGo}>
          <Icon name={nextNo ? 'play' : 'refresh'} size={17} color="#000000" />
          <Text style={styles.heroGoText} numberOfLines={1}>
            {go}
          </Text>
        </View>
      </View>
    </PressableScale>
  );
}

/** Signed out on the live app: the club's matches are a sign-in away. */
function SignInHero() {
  const { status, signIn } = useClubSync();
  return (
    <View style={styles.heroBare}>
      <Text style={[styles.posterTitle, { fontSize: 34, lineHeight: 40 }]}>Sign in to see the club’s matches</Text>
      <Text style={styles.posterBody}>Every match, live on every phone.</Text>
      <Button
        label={status === 'signing-in' ? 'Signing in…' : 'Sign in with Google'}
        icon="logo-google"
        disabled={status === 'signing-in'}
        onPress={() => void signIn()}
        style={{ marginTop: space.xl }}
      />
    </View>
  );
}

/** A match left unfinished: no longer live, still there to finish (or to look at). */
function UnfinishedRow({ match }: { match: Match }) {
  const access = useAccess();
  const state = matchState(match);
  const s = state.innings[state.current];
  const d = new Date(match.updatedAt ?? match.createdAt);
  return (
    <PressableScale scaleTo={0.98} onPress={() => openMatch(match, true)} style={styles.unfinished} accessibilityLabel={`Unfinished: ${match.teams[0].name} vs ${match.teams[1].name}`}>
      <View style={styles.unfinishedTag}>
        <Text style={styles.unfinishedTagText}>Unfinished</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.unfinishedTeams} numberOfLines={2}>
          {match.teams[0].name} vs {match.teams[1].name}
        </Text>
        <Text style={styles.unfinishedMeta} numberOfLines={1}>
          {s.battingTeam.name} {s.runs}/{s.wickets} · {oversText(s.legalBalls)} ov · {d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
        </Text>
      </View>
      <Text style={styles.unfinishedGo}>{access.score ? 'Finish it' : 'Watch'}</Text>
      <Icon name="chevron-forward" size={16} color={colors.faint} />
    </PressableScale>
  );
}

/**
 * The season as a bento box: runs big with a bar for every match, wickets and sixes stacked beside it, then the top
 * scorer and the awards. Each tile is one fact you can read from across the room.
 */
function Season({ matches }: { matches: Match[] }) {
  const { runs, wickets, sixes, fours, top, perMatch, bestBowler } = useMemo(() => {
    let r = 0;
    let w = 0;
    const per: { runs: number; winner: string | null }[] = [];
    for (const m of [...matches].reverse()) {
      let mr = 0;
      const st = matchState(m);
      for (const inn of st.innings) {
        r += inn.runs;
        w += inn.wickets;
        mr += inn.runs;
      }
      per.push({ runs: mr, winner: m.teams.find((t) => t.id === st.winner)?.name ?? null });
    }
    const careers = careerStats(matches);
    const best = [...careers].sort((a, b) => b.batting.runs - a.batting.runs)[0];
    const bowl = [...careers].sort((a, b) => b.bowling.wickets - a.bowling.wickets)[0];
    return {
      runs: r,
      wickets: w,
      sixes: careers.reduce((n, c) => n + c.batting.sixes, 0),
      fours: careers.reduce((n, c) => n + c.batting.fours, 0),
      top: best && best.batting.runs > 0 ? best : null,
      bestBowler: bowl && bowl.bowling.wickets > 0 ? bowl : null,
      perMatch: per.slice(-12),
    };
  }, [matches]);
  const peak = Math.max(1, ...perMatch.map((p) => p.runs));

  return (
    <View style={styles.bento}>
      <View style={styles.bentoRow}>
        <View style={[styles.tile, styles.tileTall]}>
          <View style={styles.tileHead}>
            <Icon name="trending-up" size={15} color={colors.muted} />
            <Text style={styles.tileLabel}>Runs</Text>
          </View>
          <Text style={styles.tileHuge} numberOfLines={1} adjustsFontSizeToFit>
            {runs.toLocaleString()}
          </Text>
          <Text style={styles.tileFoot}>
            in {matches.length} match{matches.length === 1 ? '' : 'es'}
          </Text>
          {/* A bar for each match, oldest on the left, in the colour of the side that won it (a tie is gold). */}
          <View style={styles.spark} accessibilityLabel="Runs in each match, coloured by the winner">
            {perMatch.map((p, i) => (
              <View key={i} style={[styles.sparkBar, { height: `${Math.max(8, (p.runs / peak) * 100)}%`, backgroundColor: p.winner ? (ownTeamTheme(p.winner)?.accent ?? colors.accent) : colors.gold }]} />
            ))}
          </View>
        </View>
        <View style={styles.bentoCol}>
          <View style={styles.tile}>
            <Text style={styles.tileLabel}>Wickets</Text>
            <Text style={[styles.tileBig, { color: colors.danger }]}>{wickets}</Text>
          </View>
          <View style={styles.tile}>
            <Text style={styles.tileLabel}>Sixes</Text>
            <Text style={[styles.tileBig, { color: colors.gold }]}>{sixes}</Text>
            <Text style={styles.tileFoot}>and {fours} fours</Text>
          </View>
        </View>
      </View>
      {/* The awards across the full width, then the season's two leaders side by side, bat and ball. */}
      <PressableScale scaleTo={0.98} onPress={() => router.push('/awards')} style={[styles.tile, styles.tileWide, styles.tileGold]} accessibilityLabel="Season awards">
        <Motif kind="rays" color={colors.gold} opacity={0.12} />
        <View style={styles.rowIcon}>
          <Icon name="ribbon" size={18} color={colors.gold} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.tileLabel}>Season awards</Text>
          <Text style={styles.rowTitle} numberOfLines={1}>
            See who leads
          </Text>
        </View>
        <Icon name="chevron-forward" size={16} color={colors.muted} />
      </PressableScale>
      <View style={styles.bentoRow}>
        {top && (
          <PressableScale
            scaleTo={0.97}
            wrapStyle={{ flex: 1 }}
            onPress={() => router.push({ pathname: '/player/[key]', params: { key: top.key } })}
            accessibilityLabel={`Top scorer ${top.name}, ${top.batting.runs} runs`}
            style={[styles.tile, { flex: 1 }]}
          >
            <View style={{ alignSelf: 'flex-start' }}>
              <PlayerAvatar name={top.name} size={36} />
              <View style={styles.topCrown}>
                <Icon name="crown" size={11} color={colors.gold} />
              </View>
            </View>
            <Text style={styles.tileLabel}>Top scorer</Text>
            <Text style={styles.tileName} numberOfLines={1}>
              {top.name.split(' ')[0]} <Text style={{ color: colors.gold }}>{top.batting.runs}</Text>
            </Text>
          </PressableScale>
        )}
        {bestBowler && (
          <PressableScale
            scaleTo={0.97}
            wrapStyle={{ flex: 1 }}
            onPress={() => router.push({ pathname: '/player/[key]', params: { key: bestBowler.key } })}
            accessibilityLabel={`Most wickets ${bestBowler.name}, ${bestBowler.bowling.wickets}`}
            style={[styles.tile, { flex: 1 }]}
          >
            <PlayerAvatar name={bestBowler.name} size={36} />
            <Text style={styles.tileLabel}>Most wickets</Text>
            <Text style={styles.tileName} numberOfLines={1}>
              {bestBowler.name.split(' ')[0]} <Text style={{ color: colors.danger }}>{bestBowler.bowling.wickets}</Text>
            </Text>
          </PressableScale>
        )}
      </View>
    </View>
  );
}

/**
 * A series in progress, compact: its name, the two crests either side of the score drawn big (the leader's figure
 * bright), a capsule per match in the colour of the side that won it, then how it stands and the player of the series.
 */
function SeriesCard({ s }: { s: SeriesState }) {
  const lead = s.wins[0] === s.wins[1] ? null : s.wins[0] > s.wins[1] ? 0 : 1;
  const order: [0 | 1, 0 | 1] = lead === 1 ? [1, 0] : [0, 1];
  const side = (i: 0 | 1) => (
    <View style={[styles.seriesSide, lead === 1 - i && { opacity: 0.6 }]}>
      <TeamCrest name={s.teams[i]} size={46} />
      <Text style={styles.seriesSideName} numberOfLines={1}>
        {s.teams[i].trim().split(/\s+/).slice(-1)[0]}
      </Text>
    </View>
  );
  return (
    <PressableScale
      scaleTo={0.98}
      onPress={() => router.push({ pathname: '/series/[id]', params: { id: s.id } })}
      accessibilityLabel={`Series ${s.name}: ${s.status}${s.best ? `. Player of the series ${s.best.name}` : ''}`}
      style={styles.series}
    >
      <View style={styles.seriesHead}>
        <Icon name="trophy" size={15} color={colors.gold} />
        <Text style={styles.seriesName} numberOfLines={1}>
          {s.name}
          <Text style={styles.seriesOf}>{s.over ? '  Final' : `  Best of ${s.of}`}</Text>
        </Text>
        <Icon name="chevron-forward" size={17} color={colors.faint} />
      </View>
      <View style={styles.seriesFace}>
        {/* The side ahead first, so the score reads as the status line does ("Royals lead 2–1"). */}
        {side(order[0])}
        <Text style={styles.seriesScore} numberOfLines={1} adjustsFontSizeToFit>
          {s.wins[order[0]]}
          <Text style={{ color: colors.faint }}>–</Text>
          <Text style={lead !== null ? { color: colors.faint } : null}>{s.wins[order[1]]}</Text>
        </Text>
        {side(order[1])}
      </View>
      <SeriesTrack series={s} />
      <View style={styles.seriesFoot}>
        <Text style={styles.seriesStatus} numberOfLines={1}>
          {keepScore(s.status)}
        </Text>
        {s.best && (
          <View style={styles.seriesBest}>
            <PlayerAvatar name={s.best.name} size={20} />
            <Icon name="star" size={10} color={colors.gold} />
            <Text style={styles.seriesBestText} numberOfLines={1}>
              {s.best.name.trim().split(/\s+/)[0]}
            </Text>
          </View>
        )}
      </View>
    </PressableScale>
  );
}

const PAST_W = 248;

/** A finished series, small enough to slide past: the winner's crest with the trophy, the score, a capsule per match. */
function PastSeriesCard({ s }: { s: SeriesState }) {
  const winIdx = s.wins[0] === s.wins[1] ? null : s.wins[0] > s.wins[1] ? 0 : 1;
  const winner = winIdx === null ? null : s.teams[winIdx];
  return (
    <PressableScale
      scaleTo={0.97}
      onPress={() => router.push({ pathname: '/series/[id]', params: { id: s.id } })}
      accessibilityLabel={`Series ${s.name}: ${s.status}`}
      style={styles.past}
    >
      <View style={styles.pastTop}>
        <View>
          {winner ? <TeamCrest name={winner} size={40} /> : <Icon name="trophy-outline" size={26} color={colors.gold} />}
          {winner && (
            <View style={styles.pastCup}>
              <Icon name="trophy" size={10} color={colors.gold} />
            </View>
          )}
        </View>
        <Text style={styles.pastScore}>
          {Math.max(...s.wins)}
          <Text style={{ color: colors.faint }}>–</Text>
          {Math.min(...s.wins)}
        </Text>
      </View>
      <View style={{ gap: 2 }}>
        <Text style={styles.pastName} numberOfLines={1}>
          {s.name}
        </Text>
        <Text style={styles.pastStatus} numberOfLines={1}>
          {winner ? (
            <>
              <Text style={{ color: sideText(winner), ...font.semibold }}>{winner}</Text> won
            </>
          ) : (
            'Shared'
          )}
        </Text>
      </View>
      <SeriesTrack series={s} height={6} />
    </PressableScale>
  );
}

/** What can be done with a finished match: play it again, share the result, or delete it. */
function ResultMenu({ match, onClose, onShare, onDelete }: { match: Match | null; onClose: () => void; onShare: () => void; onDelete: () => void }) {
  const [deleting, setDeleting] = useState(false);
  const access = useAccess();
  // On the live app a match is the club's: deleting it takes it off every phone.
  const { status } = useClubSync();
  const shared = status !== 'unavailable';
  const close = () => {
    setDeleting(false);
    onClose();
  };
  return (
    <Sheet visible={match !== null} onClose={close} title={match ? `${match.teams[0].name} vs ${match.teams[1].name}` : ''}>
      <View style={{ gap: space.sm }}>
        {access.score && (
          <Button
            variant="ghost"
            icon="refresh"
            label="Rematch"
            onPress={() => {
              close();
              if (match) router.push({ pathname: '/new', params: { rematch: match.id } });
            }}
          />
        )}
        <Button variant="ghost" icon="image-outline" label="Share result picture" onPress={onShare} />
        {access.admin && (
          <Button
            variant="danger"
            icon="trash-outline"
            label={deleting ? (shared ? 'Tap again to delete it for everyone' : 'Tap again to delete it') : shared ? 'Delete for everyone' : 'Delete this match'}
            onPress={() => {
              if (!deleting) return setDeleting(true);
              setDeleting(false);
              onDelete();
            }}
          />
        )}
      </View>
    </Sheet>
  );
}

const PAGE = 8;

/** Which stretch of time a match falls in, for the headings over the results: Today, Yesterday, Earlier this week… */
function when(t: number, now: Date) {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const d = new Date(t);
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'Earlier this week';
  if (days < 14) return 'Last week';
  if (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) return 'Earlier this month';
  return d.toLocaleDateString(undefined, { month: 'long', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}

/** Consecutive matches under one heading of time; the matches come newest first, so each heading appears once. */
function byWhen(list: Match[]) {
  const now = new Date();
  const groups: { title: string; matches: Match[] }[] = [];
  for (const m of list) {
    const title = when(m.createdAt, now);
    const last = groups[groups.length - 1];
    if (last && last.title === title) last.matches.push(m);
    else groups.push({ title, matches: [m] });
  }
  return groups;
}

/** The results as tickets under headings of time, with chips (All, each side, Series) that say how many each holds. */
function Results({ done, wide, onMore }: { done: Match[]; wide: boolean; onMore: (m: Match) => void }) {
  const [filter, setFilter] = useState('all');
  const [all, setAll] = useState(false);
  const teams = useMemo(() => {
    const seen = new Map<string, { name: string; count: number }>();
    for (const m of done)
      for (const t of m.teams) {
        const key = t.name.trim().toLowerCase();
        const had = seen.get(key);
        if (had) had.count++;
        else seen.set(key, { name: t.name, count: 1 });
      }
    return [...seen.entries()];
  }, [done]);
  const seriesCount = done.filter((m) => m.series).length;
  const shown = useMemo(
    () =>
      filter === 'all'
        ? done
        : filter === 'series'
          ? done.filter((m) => m.series)
          : done.filter((m) => m.teams.some((t) => t.name.trim().toLowerCase() === filter)),
    [done, filter],
  );
  const limit = wide ? PAGE * 2 : PAGE;
  const list = all ? shown : shown.slice(0, limit);
  const pick = (f: string) => {
    setFilter(f);
    setAll(false);
  };
  let n = 0;
  const groups = byWhen(list).map((g) => {
    const cards = g.matches.map((m) => (
      <Rise key={m.id} index={n++ % 6} style={wide ? { flex: 1 } : undefined}>
        <MatchTicket match={m} fill={wide} onPress={() => openMatch(m, false)} onLongPress={() => onMore(m)} onMore={() => onMore(m)} />
      </Rise>
    ));
    return (
      <View key={g.title}>
        <Text style={styles.when} accessibilityRole="header">
          {g.title}
        </Text>
        {wide ? (
          // Never narrower than a phone's card, so a side's name keeps to one line; every card in a row as tall.
          <Columns tablet={2} laptop={3} minItem={340} gap={space.sm}>
            {cards}
          </Columns>
        ) : (
          <View style={{ gap: space.sm }}>{cards}</View>
        )}
      </View>
    );
  });
  return (
    <FadeIn delay={240}>
      <SectionLabel sub="this season">Results</SectionLabel>
      {(teams.length > 1 || seriesCount > 0) && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chips}>
          <Chip label="All" count={done.length} selected={filter === 'all'} onPress={() => pick('all')} />
          {teams.map(([key, t]) => (
            <Chip key={key} label={t.name} count={t.count} selected={filter === key} onPress={() => pick(key)} />
          ))}
          {seriesCount > 0 && <Chip label="Series" icon="trophy-outline" count={seriesCount} selected={filter === 'series'} onPress={() => pick('series')} />}
        </ScrollView>
      )}
      {shown.length === 0 ? (
        <View style={styles.none}>
          <Text style={styles.noneText}>No matches for this filter yet.</Text>
          <Button variant="ghost" label="Show all results" onPress={() => pick('all')} />
        </View>
      ) : (
        <View style={{ gap: space.lg }}>{groups}</View>
      )}
      {!all && shown.length > limit && (
        <View style={{ marginTop: space.md }}>
          <Button variant="ghost" icon="chevron-down" label={`Show all ${shown.length} results`} onPress={() => setAll(true)} />
        </View>
      )}
    </FadeIn>
  );
}

/** A score like 2–1 kept on one line: word joiners either side of the dash, so a wrap never splits it. */
const keepScore = (text: string) => text.replace(/(\d)–(\d)/g, '$1\u2060–\u2060$2');

/** Morning, afternoon or evening, by the phone's clock. */
const greeting = () => {
  const h = new Date().getHours();
  return h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function Home() {
  const { matches, deleteMatch, ready, importMatches } = useMatches();
  const toast = useToast();
  const { exportEverything } = useMatchFiles(toast.show);
  const sync = useClubSync();
  const access = useAccess();
  const { prefs, setPrefs } = usePrefs();
  // Remind once a week that a lost phone shouldn't mean lost matches, unless the club sync is keeping them already.
  const clubKeeps = Boolean(sync.user) && (sync.status === 'synced' || sync.status === 'syncing');
  const [bannerGone, setBannerGone] = useState(false);
  const backupDue = !bannerGone && !clubKeeps && matches.length >= 2 && (!prefs.lastBackup || Date.now() - prefs.lastBackup > 7 * 86_400_000);
  const [more, setMore] = useState<Match | null>(null);
  const [sharing, setSharing] = useState<Match | null>(null);
  const now = Date.now();
  // A result still waiting for the scorer to confirm it is still on: it opens on the match, where it's confirmed.
  const unfinished = matches.filter((m) => !matchState(m).result || m.confirmed === false);
  // Live only while someone's at it; one left overnight is unfinished.
  const live = unfinished.filter((m) => !isStale(m, now));
  const stale = unfinished.filter((m) => isStale(m, now));
  const done = matches.filter((m) => matchState(m).result && m.confirmed !== false);
  const signedOut = sync.status === 'signed-out';
  const asked = sync.role === 'owner' ? sync.requests.length : 0;
  const series = useMemo(() => allSeries(matches), [matches]);
  const layout = useLayout();
  // What's on and the season side by side only where the season's column is wide enough for its tiles (a tablet held
  // upright stacks them). The left column then opens on a label too, so it starts level with the season beside it.
  const twoUp = layout.width >= 1000;
  const lead = !twoUp || !ready || signedOut ? null : live.length ? 'On now' : matches.length > 0 && access.score ? 'Next match' : null;
  const seriesFirst = twoUp && !lead && !backupDue && stale.length === 0;
  // On a phone, the page under the flood starts a set gap below it, so whatever comes first there drops its own space.
  const moreLive = !signedOut && live.length > 1;
  const staleShown = !signedOut && stale.length > 0;
  const pageFirst = !layout.wide && !moreLive && !staleShown && !backupDue;

  const backUp = async () => {
    if (await exportEverything()) setPrefs({ lastBackup: Date.now() });
  };

  const menus = (
    <>
      <ResultMenu
        match={more}
        onClose={() => setMore(null)}
        onShare={() => {
          setSharing(more);
          setMore(null);
        }}
        onDelete={() => {
          if (more) deleteMatch(more.id);
          setMore(null);
          toast.show('Match deleted', 'info');
        }}
      />
      {sharing && <ShareCardSheet match={sharing} all={matches} visible onClose={() => setSharing(null)} notify={toast.show} />}
      {toast.element}
    </>
  );
  // How things stand, in a line: what's on, else the series being played, else the last result.
  const running = series.find((x) => !x.over);
  const lastResult = done[0] ? matchState(done[0]).result : null;
  const standing = signedOut
    ? 'Sign in to follow the club'
    : live.length
      ? live.length === 1
        ? 'A match is on now'
        : `${live.length} matches on now`
      : !ready
        ? null
        : matches.length === 0
          ? 'Ready for the first toss?'
          : running
            ? keepScore(running.status)
            : lastResult
              ? `Last time: ${lastResult}`
              : `${done.length} played this season`;
  const insets = useSafeAreaInsets();
  const edge = useFloodEdge(insets.top + 640);
  const scrollY = useRef(new Animated.Value(0)).current;
  // Home wears the app's own colours; team colours are for team and player pages.
  const floodTint = FIELD;
  const lastSeries = matches[0]?.series ? series.find((x) => x.id === matches[0].series!.id) : undefined;
  const pieces = {
    // The brand and Settings on a small bar; the page's title is the greeting, with how things stand under it.
    header: (
      <View style={styles.head}>
        <View style={styles.topBar}>
          <AppMark size={30} />
          <Text style={styles.wordmark}>Crease</Text>
          <View style={{ flex: 1 }} />
          <GlassButton icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} />
        </View>
        <BigTitle onTint title={greeting()} sub={standing} />
      </View>
    ),
    asked: (
      <>
        {asked > 0 && (
          <FadeIn>
            <PressableScale scaleTo={0.98} onPress={() => router.push('/settings')} style={styles.asked} accessibilityLabel={`${asked} editor requests. Review in Settings`}>
              <View style={styles.askedIcon}>
                <Icon name="person-add" size={16} color={colors.onAccent} />
              </View>
              <Text style={styles.askedText}>
                {asked === 1 ? `${sync.requests[0].name} asked` : `${asked} people asked`} for editor access
              </Text>
              <Text style={styles.askedGo}>Review</Text>
              <Icon name="chevron-forward" size={16} color={colors.gold} />
            </PressableScale>
          </FadeIn>
        )}
      </>
    ),
    // The first hero: straight on the flood on a phone; its own panel in the match's colours on a wide screen.
    hero: (
      <FadeIn>
          <HeroFrame panel={layout.wide} tint={floodTint}>
          {signedOut ? (
            <SignInHero />
          ) : live[0] ? (
            <LiveHero bare match={live[0]} />
          ) : matches.length === 0 ? (
            <PosterHero />
          ) : access.score ? (
            <FixtureHero last={matches[0]} series={lastSeries} />
          ) : null}
          </HeroFrame>
      </FadeIn>
    ),
    // Any other live match in its own panel, then the ones left unfinished: on the page, under the flood.
    moreHeroes: (
      <>
        {!signedOut &&
          live.slice(1).map((m, i) => (
            <FadeIn key={m.id} delay={80 + i * 40}>
              <LiveHero match={m} />
            </FadeIn>
          ))}
        {!signedOut && stale.length > 0 && (
          <FadeIn delay={60} style={{ gap: space.sm, marginTop: layout.wide || moreLive ? space.sm : 0 }}>
            {stale.map((m) => (
              <UnfinishedRow key={m.id} match={m} />
            ))}
          </FadeIn>
        )}
      </>
    ),
    backup: (
      <>
        {backupDue && (
          <FadeIn delay={100}>
            <View style={styles.backup}>
              <Icon name="cloud-upload-outline" size={18} color={colors.gold} />
              <Text style={styles.backupBody}>{prefs.lastBackup ? 'It’s been over a week since your last backup.' : 'Your matches aren’t backed up yet.'}</Text>
              <PressableScale accessibilityLabel="Back up now" onPress={() => void backUp()} style={styles.backupButton}>
                <Text style={styles.backupButtonText}>Back up</Text>
              </PressableScale>
              <IconButton icon="close" label="Dismiss backup reminder" tint={colors.faint} onPress={() => setBannerGone(true)} />
            </View>
          </FadeIn>
        )}
      </>
    ),
    series: (
      <>
        {series.length > 0 && (
          <FadeIn delay={130}>
            <SectionLabel flush={seriesFirst || pageFirst}>Series</SectionLabel>
            {/* What's being played gets the full card; finished series slide past underneath, a small card each. */}
            <View style={{ gap: space.sm }}>
              {series
                .filter((x) => !x.over)
                .map((x, i) => (
                  <Rise key={x.id} index={i}>
                    <SeriesCard s={x} />
                  </Rise>
                ))}
            </View>
            {series.some((x) => x.over) && (
              <>
                {series.some((x) => !x.over) && <Text style={[styles.when, { marginTop: space.lg, marginBottom: 0 }]}>Finished</Text>}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  snapToInterval={PAST_W + space.sm}
                  decelerationRate="fast"
                  style={styles.carousel}
                  contentContainerStyle={styles.carouselRow}
                >
                  {series
                    .filter((x) => x.over)
                    .map((x) => (
                      <PastSeriesCard key={x.id} s={x} />
                    ))}
                </ScrollView>
              </>
            )}
          </FadeIn>
        )}
      </>
    ),
    season: (
      <>
        {ready && matches.length > 0 && (
          <FadeIn delay={160}>
            <SectionLabel flush={twoUp || (pageFirst && series.length === 0)} sub="at a glance">
              Season
            </SectionLabel>
            <Season matches={done} />
          </FadeIn>
        )}
      </>
    ),
    dev: (
      <>
        {__DEV__ && (
          // Development builds only: a season of Copan Strikers vs Copan Royals to try every screen with real-looking numbers.
          <PressableScale
            onPress={() => {
              const demo = sampleSeason();
              const { added } = importMatches(demo.matches, demo.teams);
              toast.show(added ? `Loaded ${added} sample matches` : 'Sample season already loaded', 'info');
            }}
            style={styles.devButton}
          >
            <Icon name="flask-outline" size={16} color={colors.faint} />
            <Text style={styles.devText}>Load sample season (development only)</Text>
          </PressableScale>
        )}
      </>
    ),
  };

  // A tablet or laptop: the rail has the brand, profile and settings, so the page opens on its title; what's on now
  // and what to do sit beside the season, and the results fill the width as a grid.
  if (layout.wide)
    return (
      <Screen>
        <ScrollView contentContainerStyle={widePad(layout.gutter)}>
          <Page>
            <WideHead title="Matchday" sub={`${live.length ? `${live.length} on now · ` : ''}${done.length} played this season`} />
            {pieces.asked}
            <Columns weights={[3, 2]} tablet={twoUp ? 2 : 1} gap={space.lg}>
              <View>
                {lead && <SectionLabel flush>{lead}</SectionLabel>}
                <View style={{ gap: space.sm }}>
                  {pieces.hero}
                  {pieces.moreHeroes}
                  {pieces.backup}
                  {pieces.series}
                </View>
              </View>
              <View>
                {pieces.season}
                {pieces.dev}
              </View>
            </Columns>
            {done.length > 0 && <Results done={done} wide onMore={setMore} />}
          </Page>
        </ScrollView>
        {menus}
      </Screen>
    );

  return (
    <Screen style={{ paddingTop: 0 }}>
      <Animated.ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.sm }]}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: Platform.OS !== 'web' })}
      >
        <Flood tint={floodTint} height={edge.height} fade={edge.fade} />
        {/* The greeting and the first hero sit on the colour; measured, so the flood fades out just under them. */}
        <FloodZone tint={floodTint} onLayout={edge.onLayout}>
          {pieces.header}
          {pieces.asked}
          {pieces.hero}
        </FloodZone>
        <View style={{ marginTop: AFTER_FLOOD }}>
          {pieces.moreHeroes}
          {pieces.backup && <View style={{ marginTop: backupDue && (moreLive || staleShown) ? space.md : 0 }}>{pieces.backup}</View>}
          {pieces.series}
          {pieces.season}
          {pieces.dev}
          {done.length > 0 && <Results done={done} wide={false} onMore={setMore} />}
        </View>
      </Animated.ScrollView>
      <ScrollEdgeBar
        y={scrollY}
        from={140}
        title="Crease"
        right={<IconButton icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} />}
      />
      {menus}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: 132 },
  head: { gap: space.xl, marginBottom: space.xl },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  wordmark: { color: '#FFFFFF', fontSize: 19, ...font.heavy, letterSpacing: -0.3 },

  backup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    // Frosted rather than gold, so it sits quietly on the page under the flood.
    backgroundColor: isDay ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.07)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: isDay ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.12)',
    borderRadius: radius.xl,
    paddingVertical: 4,
    paddingLeft: space.lg,
    paddingRight: 4,
    minHeight: 56,
  },
  backupBody: { flex: 1, color: colors.text, fontSize: 13, ...font.medium, lineHeight: 18 },
  backupButton: { backgroundColor: colors.text, borderRadius: radius.pill, paddingHorizontal: space.lg, height: 36, justifyContent: 'center' },
  backupButtonText: { color: colors.bg, fontSize: 13, ...font.bold },
  asked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 56,
    paddingHorizontal: space.md,
    marginBottom: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.goldDim,
  },
  askedIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  askedText: { flex: 1, color: colors.text, fontSize: 15, ...font.semibold },
  askedGo: { color: colors.text, fontSize: 13, ...font.bold },
  unfinished: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.lg,
    minHeight: 64,
  },
  unfinishedTag: { backgroundColor: colors.inset, borderRadius: radius.pill, paddingHorizontal: 10, height: 24, justifyContent: 'center' },
  unfinishedTagText: { color: colors.muted, fontSize: 12, ...font.semibold },
  unfinishedTeams: { color: colors.text, fontSize: 15, ...font.semibold },
  unfinishedMeta: { color: colors.muted, fontSize: 13, ...font.regular, marginTop: 2 },
  unfinishedGo: { color: colors.accentInk, fontSize: 15, ...font.semibold },

  // The coloured heroes (next match, live): white type on the sides' colours, a white pill to act.
  hero: { borderRadius: 28, padding: space.xl, overflow: 'hidden', gap: space.lg },
  heroBare: { gap: space.xl, paddingBottom: space.md },
  heroGlass: { borderRadius: 22, padding: space.lg },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 26, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: '#FF3B30' },
  livePillText: { color: '#FFFFFF', fontSize: 12, ...font.bold },
  faceOff: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.sm, paddingVertical: space.xs },
  side: { flex: 1, alignItems: 'center', gap: space.sm },
  crestDisc: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center' },
  sideName: { color: '#FFFFFF', fontSize: 19, lineHeight: 23, ...font.heavy, letterSpacing: -0.3, textAlign: 'center' },
  vsText: { color: 'rgba(255,255,255,0.55)', fontSize: 30, ...font.heavy, fontStyle: 'italic', letterSpacing: -1, marginTop: 36 },
  heroGo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 56, borderRadius: radius.pill, backgroundColor: '#FFFFFF', boxShadow: '0px 10px 30px rgba(0,0,0,0.25)' },
  heroGoText: { color: '#000000', ...font.semibold, fontSize: 17 },
  liveTeamRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  heroTeam: { ...font.heavy, fontSize: 22, letterSpacing: -0.4, color: '#FFFFFF' },
  heroVs: { color: 'rgba(255,255,255,0.8)', fontSize: 13, ...font.medium },
  liveScoreRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: -space.sm },
  liveScore: { ...font.heavy, fontSize: 108, lineHeight: 112, letterSpacing: -5, color: '#FFFFFF', ...type.num },
  liveWkts: { ...font.heavy, fontSize: 44, lineHeight: 84, letterSpacing: -1.5, color: 'rgba(255,255,255,0.6)' },
  liveTrack: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden', marginTop: -space.sm },
  liveFill: { height: 4, borderRadius: 2, backgroundColor: '#FFFFFF' },
  heroLine: { color: '#FFFFFF', ...font.semibold, fontSize: 15, lineHeight: 20 },

  poster: { borderRadius: 28, padding: space.xl, overflow: 'hidden' },
  posterTitle: { ...font.heavy, fontSize: 40, lineHeight: 44, letterSpacing: -1, color: '#FFFFFF' },
  posterBody: { color: 'rgba(255,255,255,0.8)', fontSize: 17, ...font.medium, lineHeight: 23, maxWidth: 320 },

  bento: { gap: space.sm },
  bentoRow: { flexDirection: 'row', gap: space.sm },
  bentoCol: { flex: 1, gap: space.sm },
  tile: { backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: 6, justifyContent: 'center' },
  tileTall: { flex: 1.25, minHeight: 216, justifyContent: 'flex-start' },
  tileWide: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tileGold: { backgroundColor: colors.goldDim, overflow: 'hidden' },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileLabel: { color: colors.muted, fontSize: 13, ...font.semibold },
  tileHuge: { color: colors.text, fontSize: 52, lineHeight: 58, ...font.heavy, letterSpacing: -2, ...type.num, marginTop: 4 },
  tileBig: { color: colors.text, fontSize: 36, lineHeight: 42, ...font.heavy, letterSpacing: -1.2, ...type.num },
  tileName: { color: colors.text, fontSize: 17, ...font.bold },
  tileFoot: { color: colors.faint, fontSize: 13, ...font.medium },
  spark: { flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'flex-end', gap: 3, marginTop: space.md },
  // Data in the label colour, not the tint: green is kept for what you can tap.
  sparkBar: { flex: 1, borderRadius: 999, minWidth: 4 },
  // A grouped list: rows in one card, a hairline between them.
  group: { backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden' },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 64 },
  hair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 72 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.goldDim, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: colors.text, fontSize: 17, ...font.semibold },
  rowSub: { color: colors.muted, fontSize: 13, ...font.regular, marginTop: 1 },
  topCrown: { position: 'absolute', right: -4, bottom: -2, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },

  series: { gap: space.md, backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, overflow: 'hidden' },
  seriesHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  seriesName: { flex: 1, minWidth: 0, ...font.bold, fontSize: 17, color: colors.text },
  seriesOf: { ...font.medium, fontSize: 13, color: colors.faint },
  seriesFace: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginVertical: -2 },
  seriesSide: { width: 76, alignItems: 'center', gap: 4 },
  seriesSideName: { color: colors.muted, fontSize: 13, ...font.semibold },
  seriesScore: { flex: 1, textAlign: 'center', ...font.heavy, fontSize: 60, lineHeight: 66, letterSpacing: -2.6, color: colors.text, ...type.num },
  seriesFoot: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 26 },
  seriesStatus: { flex: 1, minWidth: 0, color: colors.muted, fontSize: 13, ...font.semibold },
  seriesBest: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '50%', height: 26, paddingLeft: 3, paddingRight: 10, borderRadius: radius.pill, backgroundColor: colors.goldDim },
  seriesBestText: { flexShrink: 1, color: colors.text, fontSize: 12, ...font.semibold },

  carousel: { marginHorizontal: -space.lg, flexGrow: 0, marginTop: space.sm },
  carouselRow: { gap: space.sm, paddingHorizontal: space.lg },
  past: { width: PAST_W, backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: space.md, overflow: 'hidden' },
  pastTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pastCup: { position: 'absolute', right: -5, bottom: -3, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  pastScore: { color: colors.text, fontSize: 34, lineHeight: 38, letterSpacing: -1.4, ...font.heavy, ...type.num },
  pastName: { color: colors.text, fontSize: 17, ...font.bold },
  pastStatus: { color: colors.muted, fontSize: 13, ...font.medium },
  when: { color: colors.muted, fontSize: 15, ...font.semibold, marginBottom: space.sm, paddingHorizontal: 2 },
  chipScroll: { marginHorizontal: -space.lg, marginBottom: space.lg, flexGrow: 0 },
  chips: { gap: space.sm, paddingHorizontal: space.lg },
  none: { alignItems: 'center', gap: space.md, paddingVertical: space.xl },
  noneText: { color: colors.muted, fontSize: 15, ...font.medium },
  devButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    marginTop: space.md,
    height: 42,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderHi,
  },
  devText: { color: colors.faint, fontSize: 12, ...font.semibold },
});
