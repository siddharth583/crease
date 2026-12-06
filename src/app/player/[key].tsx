import { Icon, type IconName } from '../../components/Icon.tsx';
import { StumpsScreen } from '../../components/ErrorBoundary.tsx';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerAvatar, PlayerFigure } from '../../components/Avatar.tsx';
import { Card, IconButton, MetaPill, PageToneProvider, PressableScale, Screen, Segmented, SectionLabel, StatRow, useToast, inYear, matchYears, YearChips } from '../../components/ui.tsx';
import { AFTER_FLOOD, Flood, Glass, ScrollEdgeBar, GlassButton, useFloodEdge, FloodZone, HeroCard } from '../../components/Glass.tsx';
import { CountUp, GrowBar, Rise } from '../../components/motion.tsx';
import { TeamCrest } from '../../components/TeamCrest.tsx';
import { Columns, Page, useLayout } from '../../components/layout.tsx';
import { MatchRatings } from '../../components/Ratings.tsx';
import { BigHits } from '../../components/BigHits.tsx';
import { playerRatings } from '../../engine/ratings.ts';
import { BOWLER_WICKETS, matchState, oversText } from '../../engine/engine.ts';
import { BALLS_TO_CALL, bigHits, matchups, type Matchup } from '../../engine/records.ts';
import type { Match, WicketKind } from '../../engine/types.ts';
import {
  battingAverage,
  bestFigures,
  bowlingAverage,
  bowlingOvers,
  careerStats,
  COMMON_TEAM,
  economy,
  isPlaceholder,
  keyFor,
  strikeRate,
  type MatchLine,
} from '../../engine/stats.ts';
import { useMatches } from '../../store/matches.tsx';
import { useSquad } from '../../store/squad.ts';
import { useAccess, usePhotos, useSetPhoto } from '../../store/sync.tsx';
import { pickPhoto } from '../../store/files.ts';
import { colors, radius, space, type, font, forWhite, ink, isDay, pageTheme, sideTint, tintToward } from '../../theme.ts';
import { photoFor, photoKey } from '../../engine/photos.ts';

const fmt = (n: number | null, digits = 1) => (n === null ? '–' : n.toFixed(digits));
const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const shortDay = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
const openCard = (matchId: string) => router.push({ pathname: '/match/[id]/scorecard', params: { id: matchId } });
const resultWord = (won: boolean | null) => (won === null ? 'No result' : won ? 'Won' : 'Lost');

/**
 * The side they play for most (the latest of them on a tie), not just their last. Matches as the common player count
 * for neither; someone who has only ever been the common player is "Both teams".
 */
function mainTeam(matches: Match[], key: string): string {
  const count = new Map<string, { name: string; n: number; last: number }>();
  for (const m of matches)
    for (const t of m.teams)
      for (const p of t.players) {
        if (p.common || keyFor(t, p) !== key) continue;
        const k = t.name.trim().toLowerCase();
        const was = count.get(k) ?? { name: t.name.trim(), n: 0, last: 0 };
        count.set(k, { name: t.name.trim(), n: was.n + 1, last: Math.max(was.last, m.createdAt) });
      }
  const best = [...count.values()].sort((a, b) => b.n - a.n || b.last - a.last)[0];
  return best?.name ?? COMMON_TEAM;
}

type Milestone = { title: string; big: string; small: string; line: MatchLine };

/** Their landmarks, in the match each came in: a first fifty, career runs and wickets. Oldest first. */
function milestones(history: MatchLine[]): Milestone[] {
  const out: Milestone[] = [];
  let runs = 0;
  let wickets = 0;
  let fifty = false;
  const RUNS = [100, 250, 500, 1000];
  const WICKETS = [10, 25, 50];
  for (const line of [...history].reverse()) {
    const r = line.bat?.runs ?? 0;
    if (!fifty && r >= 50) {
      fifty = true;
      const score = `${r}${line.bat!.notOut ? '*' : ''}`;
      out.push({ title: `First fifty: ${score}`, big: score, small: 'First fifty', line });
    }
    for (const n of RUNS) if (runs < n && runs + r >= n) out.push({ title: `${n} career runs`, big: String(n), small: 'Career runs', line });
    runs += r;
    const w = line.bowl?.wickets ?? 0;
    for (const n of WICKETS) if (wickets < n && wickets + w >= n) out.push({ title: `${n} career wickets`, big: String(n), small: 'Career wickets', line });
    wickets += w;
  }
  return out;
}

/** Ball-by-ball figures the career totals don't keep: how each ball faced was scored off, how they got out, how their wickets fell. */
type Detail = {
  /** Balls faced by runs off the bat: dots, 1s, 2s, 3s, 4s, 6s. */
  shots: number[];
  outs: Map<WicketKind, number>;
  took: Map<WicketKind, number>;
  dots: number;
  bowled: number;
};

function detail(matches: Match[], key: string): Detail {
  const shots = [0, 0, 0, 0, 0, 0];
  const outs = new Map<WicketKind, number>();
  const took = new Map<WicketKind, number>();
  let dots = 0;
  let bowled = 0;
  const add = (m: Map<WicketKind, number>, k: WicketKind) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const m of matches) {
    const ids = new Set<string>();
    for (const t of m.teams) for (const p of t.players) if (!isPlaceholder(p.name) && keyFor(t, p) === key) ids.add(p.id);
    if (!ids.size) continue;
    // As the career figures do: the two innings of the match, not a super over.
    for (const inn of matchState(m).innings.slice(0, 2)) {
      for (const d of inn.log) {
        const b = d.ball;
        if (d.striker && ids.has(d.striker) && b.extra !== 'wide') {
          const r = !b.extra || b.extra === 'noball' ? b.runs : 0;
          shots[r >= 6 ? 5 : r === 4 ? 4 : Math.min(r, 3)] += 1;
        }
        if (d.bowler && ids.has(d.bowler) && b.extra !== 'wide' && b.extra !== 'noball') {
          bowled += 1;
          if (d.total === 0 || b.extra === 'bye' || b.extra === 'legbye') dots += 1;
        }
      }
      for (const bt of inn.batters) {
        if (ids.has(bt.id) && bt.out) add(outs, bt.out.kind);
        if (bt.out?.bowler && ids.has(bt.out.bowler) && BOWLER_WICKETS.includes(bt.out.kind)) add(took, bt.out.kind);
      }
    }
  }
  return { shots, outs, took, dots, bowled };
}

const HOW: Record<WicketKind, string> = {
  bowled: 'Bowled',
  caught: 'Caught',
  lbw: 'LBW',
  runout: 'Run out',
  stumped: 'Stumped',
  hitwicket: 'Hit wicket',
  retired: 'Retired',
  retiredout: 'Retired out',
};

// ─── Drawings ─────────────────────────────────────────────────────────────────

type Part = { label: string; value: number; color: string };

/** A ring of parts (a donut), or one part over a faint track (a progress ring). Children sit in the middle. */
function Ring({ parts, size = 120, stroke = 14, round, children }: { parts: Part[]; size?: number; stroke?: number; round?: boolean; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const shown = parts.filter((p) => p.value > 0);
  const total = round ? 1 : shown.reduce((n, p) => n + p.value, 0) || 1;
  const gap = shown.length > 1 ? 3 : 0;
  let at = 0;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={ink(0.08)} strokeWidth={stroke} fill="none" />
        {shown.map((p) => {
          const len = (Math.min(p.value, total) / total) * C;
          const el = (
            <Circle
              key={p.label}
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={p.color}
              strokeWidth={stroke}
              fill="none"
              strokeLinecap={round ? 'round' : 'butt'}
              strokeDasharray={`${Math.max(0.01, len - gap)} ${C}`}
              strokeDashoffset={-at}
            />
          );
          at += len;
          return el;
        })}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

/**
 * One bar split into its parts, as Screen Time draws a day: each part its own rounded segment with a hairline gap, in
 * Apple's vivid system colours, and under it a key in one row: each name in its colour, the count large, its share beside it.
 * Parts with nothing in them are left out of both.
 */
function Stack({ parts, unit }: { parts: Part[]; unit: string }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  if (!total) return null;
  const shown = parts.filter((p) => p.value > 0);
  // The count with its share beside it, sized down a step for each part past three so the row always fits.
  const size = [{ value: 22, share: 13 }, { value: 20, share: 12 }, { value: 17, share: 11 }, { value: 15, share: 10 }][Math.min(3, Math.max(0, shown.length - 3))]!;
  return (
    <View style={{ gap: space.lg }}>
      <View style={styles.stack}>
        {shown.map((p) => (
          <View key={p.label} style={[styles.seg, { flex: p.value, backgroundColor: p.color }]} />
        ))}
      </View>
      <View style={styles.keyGrid}>
        {shown.map((p) => (
          <View key={p.label} style={styles.keyItem} accessibilityLabel={`${p.label}: ${p.value} ${unit}, ${pct(p.value, total)} percent`}>
            <Text style={[styles.keyLabel, { color: keyInk(p.color) }]} numberOfLines={1}>
              {p.label}
            </Text>
            <Text style={[styles.keyValue, { fontSize: size.value, lineHeight: size.value + 5 }]} numberOfLines={1} adjustsFontSizeToFit>
              {p.value}
              <Text style={[styles.keyShare, { fontSize: size.share }]}> {pct(p.value, total)}%</Text>
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** A colour deep enough to read as text on the card (the light greys and yellows aren't). */
const keyInk = (c: string) => (c.toUpperCase() === '#C7C7CC' || c.toUpperCase() === '#48484A' ? colors.muted : forWhite(c));

/**
 * Counts by kind as Apple's Battery and Storage screens list them: a row each, most first, the name, a capsule as long
 * as its share of the most, and the count. Reads at a glance where a donut makes you compare angles.
 */
function Breakdown({ rows }: { rows: Part[] }) {
  const most = Math.max(1, ...rows.map((r) => r.value));
  return (
    <View style={{ gap: space.md }}>
      {rows.map((r) => (
        <View key={r.label} style={styles.brRow} accessibilityLabel={`${r.label}: ${r.value}`}>
          <Text style={styles.brLabel} numberOfLines={1}>
            {r.label}
          </Text>
          <View style={styles.brTrack}>
            <View style={[styles.brBar, { width: `${Math.max(4, (r.value / most) * 100)}%`, backgroundColor: r.color }]} />
          </View>
          <Text style={styles.brValue}>{r.value}</Text>
        </View>
      ))}
    </View>
  );
}

/** A won/lost mark: a small disc in the result's colour, with its letter so the colour isn't alone. */
function ResultDot({ won, size = 18 }: { won: boolean | null; size?: number }) {
  return (
    <View style={[styles.resDot, { width: size, height: size, borderRadius: size / 2, backgroundColor: won === true ? colors.accentDim : won === false ? colors.dangerDim : colors.inset }]}>
      <Text style={[styles.resLetter, { color: won === true ? colors.accentInk : won === false ? colors.danger : colors.faint, fontSize: size > 20 ? 13 : 11 }]}>{won === null ? '–' : won ? 'W' : 'L'}</Text>
    </View>
  );
}

type Bar = { id: string; value: number; color: string; top?: string; foot?: ReactNode; label: string };

/**
 * A bar per match, oldest on the left, each opening that match's scorecard: solid capsules in the colour of what the
 * match meant, as Apple's charts draw them. An optional dashed rule marks the average, labelled at its trailing end.
 * Many bars scroll sideways.
 */
function Bars({ bars, height = 120 }: { bars: Bar[]; height?: number }) {
  const peak = Math.max(1, ...bars.map((b) => b.value));
  const scroll = bars.length > 14;
  const end = useRef<ScrollViewInstance>(null);
  const cols = bars.map((b) => (
    <PressableScale key={b.id} scaleTo={0.92} onPress={() => openCard(b.id)} accessibilityLabel={`${b.label}. Open the scorecard`} wrapStyle={scroll ? { width: 22 } : { flex: 1, minWidth: 0 }} style={styles.barCol}>
      <Text style={styles.barTop} numberOfLines={1}>
        {b.top ?? ''}
      </Text>
      <GrowBar vertical share={Math.max(0.04, b.value / peak)} trackStyle={[styles.barTrack, { height }]} style={[styles.bar, { backgroundColor: b.color }]} />
      {b.foot}
    </PressableScale>
  ));
  return scroll ? (
    // Newest on the right, so it opens scrolled to the end.
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.barsRow} ref={end} onContentSizeChange={() => end.current?.scrollToEnd({ animated: false })}>
      {cols}
    </ScrollView>
  ) : (
    <View style={styles.barsRow}>
      {cols}
    </View>
  );
}

/** A small bento tile: a grey label, a heavy figure, an optional foot. */
function Tile({ label, value, foot, color, gold, icon, flex = 1 }: { label: string; value: string | number; foot?: string; color?: string; gold?: boolean; icon?: IconName; flex?: number }) {
  return (
    <View style={[styles.tile, { flex }, gold && styles.tileGold]} accessibilityLabel={`${label}: ${value}${foot ? `, ${foot}` : ''}`}>
      <View style={styles.tileHead}>
        {icon && <Icon name={icon} size={14} color={gold ? colors.gold : colors.muted} />}
        <Text style={styles.tileLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={[styles.tileBig, color ? { color } : null, gold && { color: colors.gold }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {foot ? (
        <Text style={styles.tileFoot} numberOfLines={1}>
          {foot}
        </Text>
      ) : null}
    </View>
  );
}

/** One rival as an avatar with the count of dismissals on a badge; opens the whole duel. */
function DuelChip({ m, name }: { m: Matchup; name: string }) {
  return (
    <PressableScale
      scaleTo={0.94}
      onPress={() => router.push({ pathname: '/rivalry', params: { bat: m.batterKey, bowl: m.bowlerKey } })}
      style={styles.duel}
      accessibilityLabel={`${name}: out ${m.outs} times in ${m.balls} balls, ${m.runs} runs, ${m.matches} match${m.matches === 1 ? '' : 'es'}. Opens the whole duel, which gets a verdict once they’ve met for ${BALLS_TO_CALL} balls`}
    >
      <View>
        <PlayerAvatar name={name} size={56} />
        <View style={styles.duelBadge}>
          <Text style={styles.duelBadgeText}>{m.outs}×</Text>
        </View>
      </View>
      <Text style={styles.duelName} numberOfLines={1}>
        {name.split(' ')[0]}
      </Text>
      <Text style={styles.duelSub} numberOfLines={1}>
        {m.runs} off {m.balls}
      </Text>
    </PressableScale>
  );
}

/** One match they played: the opponent's crest with the result on it, and their figures big on the right. */
function MatchRow({ line, first }: { line: MatchLine; first: boolean }) {
  const label = resultWord(line.won);
  const bat = line.bat ? `${line.bat.runs}${line.bat.notOut ? ' not out' : ''} off ${line.bat.balls}` : null;
  const bowl = line.bowl ? `${line.bowl.wickets} for ${line.bowl.runs} in ${oversText(line.bowl.balls)} overs` : null;
  return (
    <>
      {!first && <View style={styles.hair} />}
      <PressableScale
        scaleTo={0.98}
        onPress={() => openCard(line.matchId)}
        accessibilityLabel={`Match against ${line.opponent}, ${label}, ${day(line.date)}. ${[bat, bowl].filter(Boolean).join('. ') || 'Did not bat or bowl'}`}
        style={styles.matchRow}
      >
        <View>
          <TeamCrest name={line.opponent} size={36} />
          <View style={styles.crestBadge}>
            <ResultDot won={line.won} size={18} />
          </View>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={styles.matchOpp}>
            {line.opponent}
          </Text>
          <Text style={styles.rowSub} numberOfLines={1}>
            {shortDay(line.date)}
          </Text>
        </View>
        <View style={styles.figCol}>
          {line.bat ? (
            <Text style={[styles.fig, line.bat.runs >= 50 && { color: colors.gold }]}>
              {line.bat.runs}
              {line.bat.notOut ? '*' : ''}
              <Text style={styles.figSub}> {line.bat.balls}b</Text>
            </Text>
          ) : (
            <Text style={styles.figNone}>–</Text>
          )}
        </View>
        <View style={styles.figColNarrow}>
          {line.bowl ? (
            <Text style={styles.fig}>
              {line.bowl.wickets}/{line.bowl.runs}
            </Text>
          ) : (
            <Text style={styles.figNone}>–</Text>
          )}
        </View>
        <Icon name="chevron-forward" size={14} color={colors.faint} />
      </PressableScale>
    </>
  );
}

type Tab = 'overview' | 'batting' | 'bowling' | 'matches';
const TABS: { value: Tab; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'batting', label: 'Batting' },
  { value: 'bowling', label: 'Bowling' },
  { value: 'matches', label: 'Matches' },
];

export default function PlayerProfile() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const { matches, ready } = useMatches();
  const insets = useSafeAreaInsets();
  const edge = useFloodEdge(insets.top + 600);
  const { squad } = useSquad();
  const photos = usePhotos();
  const setPhoto = useSetPhoto();
  const { admin } = useAccess();
  const toast = useToast();
  const layout = useLayout();
  const { wide } = layout;
  const scrollY = useRef(new Animated.Value(0)).current;
  const [year, setYear] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const whole = useMemo(() => careerStats(matches).find((x) => x.key === key), [matches, key, squad]);
  // A season: only the years they played in, and every figure below from that year's matches alone.
  const years = useMemo(() => matchYears((whole?.history ?? []).map((h) => ({ createdAt: h.date }))), [whole]);
  const seasonMatches = useMemo(() => inYear(matches, year), [matches, year]);
  const c = useMemo(() => (year === null ? whole : careerStats(seasonMatches).find((x) => x.key === key) ?? whole), [whole, year, seasonMatches, key, squad]);
  // A squad regular wears the side Me, Squad and Teams show them in (their current one); anyone else the side they play for most.
  const team = useMemo(() => {
    if (!whole) return COMMON_TEAM;
    const isRegular = squad.some((p) => photoKey(p.name) === photoKey(whole.name));
    return isRegular ? whole.team : mainTeam(matches, whole.key);
  }, [matches, whole, squad]);
  const duels = useMemo(() => matchups(seasonMatches), [seasonMatches, squad]);
  const more = useMemo(() => detail(seasonMatches, key), [seasonMatches, key, squad]);
  const photo = c ? photoFor(photos, c.name) : undefined;
  // The page wears the colours of the side they play for most.
  // Their side's theme over the whole page: the flood, the highlights.
  const tone = pageTheme(team);
  const tint = sideTint(team);
  // Data marks in the side's colour; without one, cyan (green is for what you can tap).
  const mark = tone?.accent ?? colors.cyan;
  /** The side's colour a share of the way to the card: a lighter step of the same hue. */
  const step = (by: number) => tintToward(mark, by, colors.surface);
  const markInk = tone?.ink ?? colors.cyan;
  // Their match ratings out of 10 and their form, as on the squad list.
  const rated = useMemo(() => playerRatings(matches, key), [matches, key]);

  // The admin can set a squad player's photo from here.
  const regular = c ? squad.find((p) => photoKey(p.name) === photoKey(c.name)) : undefined;
  const choosePhoto = async () => {
    if (!regular) return;
    try {
      const picked = await pickPhoto();
      if (picked) await setPhoto(regular, picked);
    } catch {
      toast.show('Couldn’t save the photo. Try again.', 'error');
    }
  };
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/players'));
  const pad = wide ? layout.gutter : space.lg;

  if (!c && ready) {
    return <StumpsScreen kicker="Player not found" title="No one by that name" body="They may have been renamed." action="All players" onAction={() => router.replace('/players')} />;
  }
  if (!c) {
    return (
      <Screen>
        <View style={styles.plainBar}>
          <IconButton icon="chevron-back" label="Back" onPress={goBack} />
        </View>
        <Text style={styles.missing}>Loading…</Text>
      </Screen>
    );
  }

  const wins = c.history.filter((h) => h.won === true).length;
  const losses = c.history.filter((h) => h.won === false).length;
  const decided = wins + losses;
  // Landmarks count the whole career (a season's 100 runs isn't one); a season shows the ones that came in it.
  const marks = milestones((whole ?? c).history).filter((m) => year === null || new Date(m.line.date).getFullYear() === year);
  // Who gets them out most, and whom they get out most: every duel with a wicket in it, most wickets first.
  const byOuts = (a: Matchup, b: Matchup) => b.outs - a.outs || a.balls - b.balls;
  const nemeses = duels.filter((d) => d.batterKey === c.key && d.outs > 0).sort(byOuts).slice(0, 6);
  const hits = bigHits(duels, c.key);
  const bunnies = duels.filter((d) => d.bowlerKey === c.key && d.outs > 0).sort(byOuts).slice(0, 6);
  const firstName = c.name.split(' ')[0];
  const role = c.batting.innings && c.bowling.balls ? (c.batting.runs >= 50 && c.bowling.wickets >= 3 ? 'All-rounder' : c.bowling.wickets * 12 > c.batting.runs ? 'Bowler' : 'Batter') : c.bowling.balls ? 'Bowler' : c.batting.innings ? 'Batter' : 'Fielder';

  // Every innings, oldest first, so a chart reads left to right like a season; the last ten are their form.
  const innings = c.history.filter((h) => h.bat).reverse();
  const form = innings.slice(-10);
  const formRuns = form.reduce((n, h) => n + h.bat!.runs, 0);
  // One hue, the side's, as Apple's charts keep a series to one colour: a fifty in full strength, every other innings a
  // lighter step of it, a duck in red (the one colour that means something went wrong).
  const runColour = (runs: number, duck: boolean) => (runs >= 50 ? mark : duck ? colors.danger : step(0.45));
  const inningsBar = (h: MatchLine, result: boolean): Bar => {
    const { runs, balls, notOut } = h.bat!;
    const duck = runs === 0 && !notOut;
    return {
      id: h.matchId,
      value: runs,
      color: runColour(runs, duck),
      top: `${runs}${notOut ? '*' : ''}`,
      foot: result ? <View style={{ marginTop: 6 }}><ResultDot won={h.won} /></View> : undefined,
      label: `${runs}${notOut ? ' not out' : ''} off ${balls} against ${h.opponent}, ${shortDay(h.date)}${result ? `, ${resultWord(h.won)}` : ''}`,
    };
  };

  const avg = battingAverage(c);
  const sr = strikeRate(c);
  const boundaryRuns = c.batting.fours * 4 + c.batting.sixes * 6;
  const running = Math.max(0, c.batting.runs - boundaryRuns);
  const concededBound = c.bowling.fours * 4 + c.bowling.sixes * 6;
  const concededOther = Math.max(0, c.bowling.runs - concededBound);
  const spells = c.history.filter((h) => h.bowl).reverse();
  const best = c.bowling.best ? c.history.find((h) => h.bowl && h.bowl.wickets === c.bowling.best!.wickets && h.bowl.runs === c.bowling.best!.runs) : undefined;
  const outs = [...more.outs.entries()].sort((a, b) => b[1] - a[1]);
  const took = [...more.took.entries()].sort((a, b) => b[1] - a[1]);
  // Part-of-a-whole charts are one ramp of the side's colour, darkest for the biggest hit, so a six, a four and a single
  // are the same colour in every chart on the page; a dot is the system grey.
  const DOT = isDay ? '#C7C7CC' : '#48484A';
  const SHOT_COLOURS = [DOT, step(0.72), step(0.6), step(0.5), step(0.32), mark];

  // Their matches under a heading for each month, newest first.
  const months: { title: string; lines: MatchLine[] }[] = [];
  for (const h of c.history) {
    const title = new Date(h.date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const last = months[months.length - 1];
    if (last && last.title === title) last.lines.push(h);
    else months.push({ title, lines: [h] });
  }

  const sections = {
    // ── Overview ──
    glance: (c.batting.innings > 0 || c.bowling.balls > 0) && (
      <>
        <SectionLabel sub={year === null ? 'career' : String(year)}>At a glance</SectionLabel>
        <View style={styles.bento}>
          <View style={styles.bentoRow}>
            {c.batting.innings > 0 && (
              <PressableScale scaleTo={0.98} wrapStyle={{ flex: 1.15 }} onPress={() => setTab('batting')} accessibilityLabel={`Batting average ${fmt(avg)}, strike rate ${fmt(sr, 0)}, best ${c.batting.highest}${c.batting.highestNotOut ? ' not out' : ''}. Open batting`} style={[styles.tile, styles.tileTall]}>
                <View style={styles.tileHead}>
                  <Icon name="cricket" size={14} color={markInk} />
                  <Text style={styles.tileLabel}>Average</Text>
                </View>
                <Text style={styles.tileHuge} numberOfLines={1} adjustsFontSizeToFit>
                  {fmt(avg)}
                </Text>
                <View style={{ flex: 1 }} />
                <View style={styles.miniPair}>
                  <View>
                    <Text style={styles.miniValue}>{fmt(sr, 0)}</Text>
                    <Text style={styles.miniLabel}>Strike rate</Text>
                  </View>
                  <View>
                    <Text style={[styles.miniValue, c.batting.highest >= 50 && { color: colors.gold }]}>
                      {c.batting.highest}
                      {c.batting.highestNotOut ? '*' : ''}
                    </Text>
                    <Text style={styles.miniLabel}>Best</Text>
                  </View>
                </View>
              </PressableScale>
            )}
            <View style={styles.bentoCol}>
              <View style={[styles.tile, styles.ringTile]} accessibilityLabel={`Won ${wins} of ${c.matches} matches`}>
                <Ring parts={[{ label: 'Won', value: c.matches ? wins / c.matches : 0, color: mark }]} size={54} stroke={7} round>
                  <Text style={styles.ringSmall}>{pct(wins, c.matches)}%</Text>
                </Ring>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.tileLabel}>Won</Text>
                  <Text style={styles.ringFoot} numberOfLines={1}>
                    {wins}/{c.matches}
                  </Text>
                </View>
              </View>
              {c.bowling.balls > 0 ? (
                <PressableScale scaleTo={0.98} wrapStyle={{ flex: 1 }} onPress={() => setTab('bowling')} accessibilityLabel={`${c.bowling.wickets} wickets, economy ${fmt(economy(c), 2)}. Open bowling`} style={[styles.tile, { flex: 1 }]}>
                  <View style={styles.tileHead}>
                    <Icon name="baseball" size={14} color={colors.danger} />
                    <Text style={styles.tileLabel}>Wickets</Text>
                  </View>
                  <Text style={[styles.tileBig, { color: colors.danger }]}>{c.bowling.wickets}</Text>
                  <Text style={styles.tileFoot}>Econ {fmt(economy(c), 2)}</Text>
                </PressableScale>
              ) : (
                <Tile label="Fifties" value={c.batting.fifties} gold={c.batting.fifties > 0} icon="ribbon" />
              )}
            </View>
          </View>
        </View>
      </>
    ),
    form: form.length > 1 && (
      <>
        <SectionLabel sub={`last ${form.length}`}>Form</SectionLabel>
        <View style={[styles.card, { gap: space.md }]}>
          <View style={styles.cardHead}>
            <View>
              <Text style={styles.cardBig}>
                {formRuns}
                <Text style={styles.cardUnit}> runs</Text>
              </Text>
            </View>
            {rated.form !== null && (
              <View style={styles.formScore} accessibilityLabel={`Form rating ${rated.form.toFixed(1)} out of 10`}>
                <Ring parts={[{ label: 'Form', value: rated.form / 10, color: rated.form >= 8 ? colors.gold : mark }]} size={48} stroke={6} round>
                  <Text style={styles.ringTiny}>{rated.form.toFixed(1)}</Text>
                </Ring>
              </View>
            )}
          </View>
          <Bars bars={form.map((h) => inningsBar(h, true))} height={96} />
        </View>
      </>
    ),
    ratings: rated.history.length > 0 && (
      <>
        <SectionLabel sub="out of 10">Match ratings</SectionLabel>
        <Card>
          <MatchRatings history={rated.history} tint={mark} />
        </Card>
      </>
    ),
    marks: marks.length > 0 && (
      <>
        <SectionLabel sub={String(marks.length)}>Milestones</SectionLabel>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.plaques, wide && { paddingHorizontal: 0 }]} style={wide ? undefined : styles.bleed}>
          {[...marks].reverse().map((m) => (
            <PressableScale
              key={`${m.title}-${m.line.matchId}`}
              scaleTo={0.96}
              onPress={() => openCard(m.line.matchId)}
              accessibilityLabel={`${m.title}, against ${m.line.opponent}, ${day(m.line.date)}`}
              style={styles.plaque}
            >
              <Icon name={m.small === 'Career wickets' ? 'baseball' : m.small === 'First fifty' ? 'ribbon' : 'trophy'} size={18} color={colors.gold} />
              <Text style={styles.plaqueBig}>{m.big}</Text>
              <Text style={styles.plaqueSmall} numberOfLines={1}>
                {m.small}
              </Text>
              <Text style={styles.plaqueFoot} numberOfLines={1}>
                {shortDay(m.line.date)}
              </Text>
            </PressableScale>
          ))}
        </ScrollView>
      </>
    ),
    rivals:
      nemeses.length > 0 || bunnies.length > 0 ? (
        <>
          <SectionLabel>Rivalries</SectionLabel>
          <View style={[styles.card, { gap: space.lg, paddingHorizontal: 0 }]}>
            {[
              { title: `Gets ${firstName} out`, list: nemeses, who: (d: Matchup) => d.bowler, icon: 'warning' as const, col: colors.danger },
              { title: `${firstName} gets out`, list: bunnies, who: (d: Matchup) => d.batter, icon: 'flame' as const, col: markInk },
            ]
              .filter((g) => g.list.length > 0)
              .map((g) => (
                <View key={g.title} style={{ gap: space.sm }}>
                  <View style={[styles.tileHead, { paddingHorizontal: space.lg }]}>
                    <Icon name={g.icon} size={14} color={g.col} />
                    <Text style={styles.tileLabel}>{g.title}</Text>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.duels}>
                    {g.list.map((d) => (
                      <DuelChip key={d.id} m={d} name={g.who(d)} />
                    ))}
                  </ScrollView>
                </View>
              ))}
          </View>
        </>
      ) : null,
    fielding: (
      <>
        <SectionLabel>Fielding</SectionLabel>
        <View style={styles.bentoRow}>
          <Tile label="Catches" value={c.fielding.catches} />
          <Tile label="Run outs" value={c.fielding.runOuts} />
          <Tile label="Stumpings" value={c.fielding.stumpings} />
        </View>
      </>
    ),

    // ── Batting ──
    batHero: c.batting.innings ? (
      <>
        <SectionLabel sub={`${c.batting.innings} innings`}>Batting</SectionLabel>
        <View style={styles.bento}>
          <View style={[styles.card, styles.heroCard]}>
            <View style={{ flex: 1, minWidth: 0 }} accessibilityLabel={`Average ${fmt(avg)}`}>
              <Text style={styles.tileLabel}>Average</Text>
              <CountUp value={avg ?? 0} format={() => fmt(avg)} style={styles.heroCardFig} />
              <Text style={styles.tileFoot}>
                {c.batting.notOuts} not out
              </Text>
            </View>
            <View accessibilityLabel={`Strike rate ${fmt(sr, 0)}`} style={{ alignItems: 'center', gap: 6 }}>
              <Ring parts={[{ label: 'Strike rate', value: Math.min(1, (sr ?? 0) / 200), color: mark }]} size={104} stroke={11} round>
                <Text style={styles.ringMid}>{fmt(sr, 0)}</Text>
              </Ring>
              <Text style={styles.miniLabel}>Strike rate</Text>
            </View>
          </View>
          <View style={styles.bentoRow}>
            <Tile label="Runs" value={c.batting.runs} />
            <Tile label="Highest" value={`${c.batting.highest}${c.batting.highestNotOut ? '*' : ''}`} gold={c.batting.highest >= 50} />
            <Tile label="Innings" value={c.batting.innings} />
          </View>
          <View style={styles.bentoRow}>
            <Tile label="Fifties" value={c.batting.fifties} gold={c.batting.fifties > 0} />
            <Tile label="Not outs" value={c.batting.notOuts} />
            <Tile label="Ducks" value={c.batting.ducks} />
          </View>
        </View>
      </>
    ) : (
      <>
        <SectionLabel>Batting</SectionLabel>
        <Card>
          <Text style={styles.none}>Hasn’t batted yet.</Text>
        </Card>
      </>
    ),
    inningsChart: innings.length > 1 && (
      <>
        <SectionLabel sub={String(innings.length)}>Innings</SectionLabel>
        <View style={[styles.card, { gap: space.md }]}>
          <Bars bars={innings.map((h) => inningsBar(h, false))} height={120} />
        </View>
      </>
    ),
    shots: more.shots.some(Boolean) && (
      <>
        <SectionLabel sub={`${more.shots.reduce((a, b) => a + b, 0)} balls`}>Scoring shots</SectionLabel>
        <View style={styles.card}>
          <Stack unit="balls" parts={['Dots', '1s', '2s', '3s', '4s', '6s'].map((label, i) => ({ label, value: more.shots[i], color: SHOT_COLOURS[i] }))} />
        </View>
      </>
    ),
    batRuns: c.batting.runs > 0 && (
      <>
        <SectionLabel sub={`${pct(boundaryRuns, c.batting.runs)}% in boundaries`}>Runs</SectionLabel>
        <View style={styles.card}>
          <Stack
            unit="runs"
            parts={[
              { label: 'Sixes', value: c.batting.sixes * 6, color: mark },
              { label: 'Fours', value: c.batting.fours * 4, color: step(0.32) },
              { label: 'Running', value: running, color: step(0.66) },
            ]}
          />
        </View>
      </>
    ),
    dismissals: outs.length > 0 && (
      <>
        <SectionLabel sub={`${c.batting.innings - c.batting.notOuts} outs${c.batting.notOuts ? ` · ${c.batting.notOuts} not out` : ''}`}>Dismissals</SectionLabel>
        <View style={styles.card}>
          <Breakdown rows={outs.map(([k, n], i) => ({ label: HOW[k], value: n, color: i === 0 ? mark : step(0.4) }))} />
        </View>
      </>
    ),
    bigHits: <BigHits hits={hits} first={firstName} />,

    // ── Bowling ──
    bowlHero: c.bowling.balls ? (
      <>
        <SectionLabel sub={`${c.bowling.innings} innings`}>Bowling</SectionLabel>
        <View style={styles.bento}>
          <View style={[styles.card, styles.heroCard]}>
            <View style={{ flex: 1, minWidth: 0 }} accessibilityLabel={`${c.bowling.wickets} wickets`}>
              <Text style={styles.tileLabel}>Wickets</Text>
              <CountUp value={c.bowling.wickets} style={styles.heroCardFig} />
              <Text style={styles.tileFoot}>in {c.bowling.innings} innings</Text>
            </View>
            <View style={styles.vRule} />
            <View style={{ flex: 1, minWidth: 0 }} accessibilityLabel={`Economy ${fmt(economy(c), 2)}`}>
              <Text style={styles.tileLabel}>Economy</Text>
              <Text style={styles.heroCardFig} numberOfLines={1} adjustsFontSizeToFit>
                {fmt(economy(c), 2)}
              </Text>
              <Text style={styles.tileFoot}>runs an over</Text>
            </View>
          </View>
          {/* Two rows of three, as the batting tab has: the same grid on both, so the eye knows where to look. */}
          <View style={styles.bentoRow}>
            {best ? (
              <PressableScale scaleTo={0.97} wrapStyle={{ flex: 1 }} onPress={() => openCard(best.matchId)} accessibilityLabel={`Best figures ${bestFigures(c)} against ${best.opponent}, ${day(best.date)}. Open the scorecard`} style={[styles.tile, { flex: 1 }]}>
                <View style={styles.tileHead}>
                  <Icon name="trophy" size={14} color={colors.gold} />
                  <Text style={styles.tileLabel}>Best</Text>
                </View>
                <Text style={styles.tileBig} numberOfLines={1} adjustsFontSizeToFit>{bestFigures(c)}</Text>
              </PressableScale>
            ) : (
              <Tile label="Best" value={bestFigures(c)} />
            )}
            <Tile label="Overs" value={bowlingOvers(c)} />
            <Tile label="Maidens" value={c.bowling.maidens} />
          </View>
          <View style={styles.bentoRow}>
            <Tile label="Average" value={fmt(bowlingAverage(c))} />
            <Tile label="Strike rate" value={c.bowling.wickets ? fmt(c.bowling.balls / c.bowling.wickets) : '–'} />
            <Tile label="Dot balls" value={`${pct(more.dots, more.bowled)}%`} />
          </View>
        </View>
      </>
    ) : (
      <>
        <SectionLabel>Bowling</SectionLabel>
        <Card>
          <Text style={styles.none}>Hasn’t bowled yet.</Text>
        </Card>
      </>
    ),
    spells: spells.length > 1 && (
      <>
        <SectionLabel sub="per match">Wickets</SectionLabel>
        <View style={styles.card}>
          <Bars
            height={96}
            bars={spells.map((h) => {
              const b = h.bowl!;
              return {
                id: h.matchId,
                value: b.wickets,
                color: b.wickets >= 3 ? mark : b.wickets > 0 ? step(0.35) : ink(0.22),
                top: spells.length > 8 ? `${b.wickets}` : `${b.wickets}/${b.runs}`,
                label: `${b.wickets} for ${b.runs} in ${oversText(b.balls)} overs against ${h.opponent}, ${shortDay(h.date)}`,
              };
            })}
          />
        </View>
      </>
    ),
    took: took.length > 0 && (
      <>
        <SectionLabel sub={`${c.bowling.wickets} wickets`}>How they fell</SectionLabel>
        <View style={styles.card}>
          <Breakdown rows={took.map(([k, n], i) => ({ label: HOW[k], value: n, color: i === 0 ? mark : step(0.4) }))} />
        </View>
      </>
    ),
    bowlRuns: c.bowling.runs > 0 && (
      <>
        <SectionLabel sub={`${pct(concededBound, c.bowling.runs)}% in boundaries`}>Conceded</SectionLabel>
        <View style={styles.card}>
          <Stack
            unit="runs"
            parts={[
              { label: 'Sixes', value: c.bowling.sixes * 6, color: mark },
              { label: 'Fours', value: c.bowling.fours * 4, color: step(0.32) },
              { label: 'Others', value: concededOther, color: step(0.66) },
            ]}
          />
          <View style={[styles.miniPair, styles.cardFoot]}>
            <Text style={styles.footStat}>
              <Text style={styles.footStatNum}>{c.bowling.sixes}</Text> sixes
            </Text>
            <Text style={styles.footStat}>
              <Text style={styles.footStatNum}>{c.bowling.fours}</Text> fours
            </Text>
          </View>
        </View>
      </>
    ),

    // ── Matches ──
    record: (
      <>
        <SectionLabel sub={`${c.history.length}`}>Matches</SectionLabel>
        <View style={[styles.card, { gap: space.md }]} accessibilityLabel={`Won ${wins}, lost ${losses}, ${c.history.length - decided} no result`}>
          <View style={styles.recordRow}>
            {[
              { n: wins, l: 'Won', col: colors.accentInk },
              { n: losses, l: 'Lost', col: colors.danger },
              { n: c.history.length - decided, l: 'No result', col: colors.faint },
            ].map((r) => (
              <View key={r.l} style={{ flex: 1 }}>
                <Text style={[styles.recordNum, { color: r.n ? r.col : colors.faint }]}>{r.n}</Text>
                <Text style={styles.miniLabel}>{r.l}</Text>
              </View>
            ))}
          </View>
          <View style={styles.stack}>
            {wins > 0 && <View style={{ flex: wins, backgroundColor: colors.accent }} />}
            {losses > 0 && <View style={{ flex: losses, backgroundColor: colors.danger }} />}
            {c.history.length - decided > 0 && <View style={{ flex: c.history.length - decided, backgroundColor: ink(0.16) }} />}
          </View>
        </View>
      </>
    ),
    matches: (
      <View style={{ gap: space.lg, marginTop: space.lg }}>
        {months.map((g) => {
          const w = g.lines.filter((h) => h.won === true).length;
          const l = g.lines.filter((h) => h.won === false).length;
          return (
            <View key={g.title}>
              <View style={styles.monthHead}>
                <Text style={styles.groupHead} accessibilityRole="header">
                  {g.title}
                </Text>
                <Text style={styles.monthRecord} accessibilityLabel={`${w} won, ${l} lost`}>
                  {w}–{l}
                </Text>
              </View>
              <View style={styles.group}>
                <View style={styles.colHeads} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                  <Text style={[styles.colHead, styles.figCol]}>Bat</Text>
                  <Text style={[styles.colHead, styles.figColNarrow]}>Bowl</Text>
                  <View style={{ width: 14 }} />
                </View>
                {g.lines.map((h, i) => (
                  <MatchRow key={h.matchId} line={h} first={i === 0} />
                ))}
              </View>
            </View>
          );
        })}
      </View>
    ),
  };

  const pane = (kids: ReactNode[]) => (
    <View key={tab}>
      {kids.filter(Boolean).map((k, i) => (
        <Rise key={i} index={i} step={70}>
          {k}
        </Rise>
      ))}
    </View>
  );
  const two = (l: ReactNode[], r: ReactNode[]) => (
    <Columns weights={[1, 1]} gap={space.lg} key={tab}>
      <View>{l.filter(Boolean).map((k, i) => <View key={i}>{k}</View>)}</View>
      <View>{r.filter(Boolean).map((k, i) => <View key={i}>{k}</View>)}</View>
    </Columns>
  );
  const content =
    tab === 'overview'
      ? wide
        ? two([sections.glance, sections.form, sections.ratings], [sections.marks, sections.rivals, sections.fielding])
        : pane([sections.glance, sections.form, sections.ratings, sections.marks, sections.rivals, sections.fielding])
      : tab === 'batting'
        ? wide
          ? two([sections.batHero, sections.inningsChart, sections.dismissals], [sections.shots, sections.batRuns, sections.bigHits])
          : pane([sections.batHero, sections.inningsChart, sections.shots, sections.batRuns, sections.dismissals, sections.bigHits])
        : tab === 'bowling'
          ? wide
            ? two([sections.bowlHero, sections.spells], [sections.took, sections.bowlRuns])
            : pane([sections.bowlHero, sections.spells, sections.took, sections.bowlRuns])
          : wide
            ? <View key={tab} style={{ maxWidth: 720 }}>{sections.record}{sections.matches}</View>
            : pane([sections.record, sections.matches]);

  const teamPill =
    team === COMMON_TEAM ? (
      // The common player has no one side: a label, not a link to an empty page.
      <MetaPill onTint icon="people" label={team} />
    ) : (
      <PressableScale scaleTo={0.95} hitSlop={10} onPress={() => router.push({ pathname: '/team/[name]', params: { name: team } })} accessibilityLabel={`${team} team page`} style={styles.teamPill}>
        <TeamCrest name={team} size={18} />
        <Text style={styles.teamPillText} numberOfLines={1}>
          {team}
        </Text>
        <Icon name="chevron-forward" size={12} color="#FFFFFF" />
      </PressableScale>
    );

  const hero = (
    <View style={styles.heroBare}>
      <View style={styles.topBar}>
        <GlassButton icon="chevron-back" label="Back" onPress={goBack} />
        <View style={{ flex: 1 }} />
        <PressableScale scaleTo={0.94} accessibilityLabel={`Compare ${c.name} with another player`} onPress={() => router.push({ pathname: '/compare', params: { a: c.key } })}>
          <Glass tone="onColor" style={styles.glassPill}>
            <Icon name="git-compare-outline" size={17} color="#FFFFFF" />
            <Text style={styles.glassPillText}>Compare</Text>
          </Glass>
        </PressableScale>
      </View>
      <View style={[styles.who, wide && { flexDirection: 'row', alignItems: 'center', gap: space.xl }]}>
        <View style={{ alignSelf: 'flex-start' }}>
        <PlayerFigure
          photo={photo}
          width={wide ? 190 : 150}
          height={wide ? 220 : 176}
          fallback={
            <Glass tone="onColor" style={[styles.ring, wide && styles.ringWide, tone?.kit && { borderWidth: 1.5, borderColor: tone.kit.gold }]}>
              <PlayerAvatar name={c.name} size={wide ? 152 : 120} />
            </Glass>
          }
        />
        {/* The admin sets a regular's photo from the photo itself, as on Me. */}
        {admin && regular ? (
          <PressableScale accessibilityLabel={photo ? `Change ${c.name}’s photo` : `Add a photo of ${c.name}`} onPress={() => void choosePhoto()} scaleTo={0.9} hitSlop={8} style={styles.camera}>
            <Icon name="camera" size={16} color="#000000" />
          </PressableScale>
        ) : null}
        </View>
        <View style={{ gap: space.md, flexShrink: 1 }}>
          <Text style={[styles.name, longestWord(c.name) > 10 && styles.nameLong, wide && styles.nameWide, tone?.kit && { color: tone.kit.type }]} numberOfLines={2} accessibilityRole="header">
            {c.name}
          </Text>
          <View style={styles.pills}>
            {teamPill}
            <MetaPill onTint icon={role === 'Bowler' ? 'baseball' : role === 'Fielder' ? 'hand-left' : 'cricket'} label={role} />
            {rated.form !== null && <MetaPill onTint icon="flame" label={`Form ${rated.form.toFixed(1)}`} />}
          </View>
        </View>
      </View>
      <View accessibilityLabel={`${c.batting.runs} career runs`}>
        <View style={styles.figRow}>
          <CountUp value={c.batting.runs} style={[styles.heroFig, wide && styles.heroFigWide]} />
          <Text style={styles.heroFigUnit}>runs</Text>
        </View>
      </View>
      <HeroCard style={[styles.heroGlass, wide && { maxWidth: 560 }]}>
        <StatRow
          size={24}
          items={[
            { value: String(c.matches), label: 'Matches' },
            { value: String(wins), label: 'Wins' },
            { value: String(c.bowling.wickets), label: 'Wickets' },
          ]}
        />
      </HeroCard>
    </View>
  );

  return (
    <PageToneProvider value={tone}>
      <Screen style={{ paddingTop: 0 }}>
        <Animated.ScrollView
          contentContainerStyle={{ paddingHorizontal: pad, paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.xxl }}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: Platform.OS !== 'web' })}
        >
          <Flood motif="bat" team={team} tint={tint} height={edge.height} fade={edge.fade} />
          {/* The hero sits on their colour; measured, so the flood fades out just under it and the seasons and tabs
              start on the page. */}
          <FloodZone tint={tint} onLayout={edge.onLayout}>
            <Page>{hero}</Page>
          </FloodZone>
          <Page>
            {years.length > 1 && (
              <View style={{ marginTop: AFTER_FLOOD }}>
                <YearChips years={years} value={year} onChange={setYear} />
              </View>
            )}
            <View style={[styles.tabs, years.length < 2 && { marginTop: AFTER_FLOOD }]} accessibilityRole="tablist">
              <Segmented options={TABS} value={tab} onChange={setTab} />
            </View>
            {content}
          </Page>
        </Animated.ScrollView>
        <ScrollEdgeBar
          y={scrollY}
          from={wide ? 200 : 260}
          title={c.name}
          left={<IconButton icon="chevron-back" label="Back" onPress={goBack} />}
          right={<IconButton icon="git-compare-outline" label={`Compare ${c.name} with another player`} onPress={() => router.push({ pathname: '/compare', params: { a: c.key } })} />}
        />
        {toast.element}
      </Screen>
    </PageToneProvider>
  );
}

/** A long word (a surname like Bhattacharjee) gets smaller type, so it fits on its line rather than being cut. */
const longestWord = (name: string) => Math.max(...name.split(/\s+/).map((w) => w.length));

const styles = StyleSheet.create({
  plainBar: { flexDirection: 'row', paddingHorizontal: space.lg, paddingVertical: space.sm },
  missing: { color: colors.muted, textAlign: 'center', marginTop: space.xxl, fontSize: 15, ...font.medium },
  center: { alignItems: 'center', justifyContent: 'center' },

  // The flood: white type on their side's colour.
  heroBare: { gap: space.xl, paddingBottom: space.sm },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  glassPill: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: space.lg, borderRadius: 22 },
  glassPillText: { color: '#FFFFFF', fontSize: 15, ...font.semibold },
  who: { gap: space.lg },
  camera: { position: 'absolute', right: 6, bottom: 6, width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 4px 14px rgba(0,0,0,0.25)' },
  ring: { width: 136, height: 136, borderRadius: 68, alignItems: 'center', justifyContent: 'center' },
  ringWide: { width: 172, height: 172, borderRadius: 86 },
  name: { color: '#FFFFFF', fontSize: 44, lineHeight: 48, ...font.heavy, letterSpacing: -1.6 },
  nameLong: { fontSize: 36, lineHeight: 40, letterSpacing: -1.2 },
  nameWide: { fontSize: 60, lineHeight: 64, letterSpacing: -2.4 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  teamPill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 26, paddingLeft: 4, paddingRight: 10, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.2)', maxWidth: 220 },
  teamPillText: { color: '#FFFFFF', fontSize: 12, ...font.semibold, flexShrink: 1 },
  figRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, marginTop: -space.md },
  heroFig: { color: '#FFFFFF', fontSize: 104, lineHeight: 108, ...font.heavy, letterSpacing: -4.5, ...type.num },
  heroFigWide: { fontSize: 120, lineHeight: 124, letterSpacing: -5 },
  heroFigUnit: { color: 'rgba(255,255,255,0.7)', fontSize: 24, ...font.heavy, letterSpacing: -0.5, marginBottom: 18 },
  heroGlass: { borderRadius: 22, padding: space.lg, marginTop: -space.sm },

  tabs: { marginTop: space.xl + 8 },

  // Bento tiles, as on Home.
  bento: { gap: space.sm },
  bentoRow: { flexDirection: 'row', gap: space.sm },
  bentoCol: { flex: 1, gap: space.sm },
  tile: { backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: 4, justifyContent: 'center' },
  tileTall: { flex: 1, minHeight: 216, justifyContent: 'flex-start' },
  tileGold: {},
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileLabel: { color: colors.muted, fontSize: 13, ...font.semibold },
  tileHuge: { color: colors.text, fontSize: 64, lineHeight: 70, ...font.heavy, letterSpacing: -2.6, ...type.num, marginTop: 2 },
  tileBig: { color: colors.text, fontSize: 30, lineHeight: 36, ...font.heavy, letterSpacing: -1, ...type.num },
  tileFoot: { color: colors.faint, fontSize: 13, ...font.medium },
  ringTile: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  ringSmall: { color: colors.text, fontSize: 13, ...font.heavy, letterSpacing: -0.4, ...type.num },
  ringTiny: { color: colors.text, fontSize: 13, ...font.heavy, ...type.num },
  ringMid: { color: colors.text, fontSize: 30, lineHeight: 34, ...font.heavy, letterSpacing: -1, ...type.num },
  ringFoot: { color: colors.text, fontSize: 20, ...font.bold, ...type.num, marginTop: 2 },
  miniPair: { flexDirection: 'row', gap: space.xl },
  miniValue: { color: colors.text, fontSize: 20, ...font.heavy, letterSpacing: -0.5, ...type.num },
  miniLabel: { color: colors.faint, fontSize: 12, ...font.medium },

  // Cards: a surface with a drawing in it.
  card: { backgroundColor: colors.surface, borderRadius: 24, padding: space.lg },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardBig: { color: colors.text, fontSize: 34, lineHeight: 40, ...font.heavy, letterSpacing: -1.2, ...type.num },
  cardUnit: { color: colors.faint, fontSize: 17, ...font.bold, letterSpacing: 0 },
  cardFoot: { marginTop: space.md, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  footStat: { color: colors.muted, fontSize: 13, ...font.medium },
  footStatNum: { color: colors.text, fontSize: 17, ...font.heavy, ...type.num },
  formScore: { alignItems: 'center' },
  heroCard: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.xl },
  heroCardFig: { color: colors.text, fontSize: 64, lineHeight: 70, ...font.heavy, letterSpacing: -2.6, ...type.num },
  vRule: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: colors.border },

  // Bars, one per match.
  barsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, position: 'relative' },
  barCol: { alignItems: 'center' },
  barTop: { height: 18, color: colors.muted, fontSize: 11, lineHeight: 16, ...font.semibold, ...type.num },
  barTrack: { width: '100%', maxWidth: 26, justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 999 },
  resDot: { alignItems: 'center', justifyContent: 'center' },
  resLetter: { ...font.heavy, lineHeight: 14 },

  // A stacked bar and its key.
  stack: { flexDirection: 'row', height: 12, gap: 3 },
  seg: { borderRadius: 6, minWidth: 6 },
  brRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  brLabel: { width: 92, color: colors.text, fontSize: 15, ...font.medium },
  brTrack: { flex: 1, height: 10 },
  brBar: { height: 10, borderRadius: 5 },
  brValue: { minWidth: 28, textAlign: 'right', color: colors.text, fontSize: 17, ...font.heavy, ...type.num },
  keyGrid: { flexDirection: 'row', gap: space.sm },
  keyItem: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', gap: 1 },
  keyLabel: { color: colors.muted, fontSize: 13, ...font.semibold, flexShrink: 1 },
  keyValue: { color: colors.text, fontSize: 22, lineHeight: 28, ...font.heavy, letterSpacing: -0.6, ...type.num },
  keyShare: { color: colors.faint, fontSize: 13, letterSpacing: 0, ...font.semibold, ...type.num },

  // A donut and its key.

  // Milestones: gold plaques in a row.
  bleed: { marginHorizontal: -space.lg },
  plaques: { gap: space.sm, paddingHorizontal: space.lg },
  plaque: { width: 128, borderRadius: 24, padding: space.lg, backgroundColor: colors.surface, gap: 2 },
  plaqueBig: { color: colors.text, fontSize: 34, lineHeight: 40, ...font.heavy, letterSpacing: -1.2, ...type.num, marginTop: space.sm },
  plaqueSmall: { color: colors.text, fontSize: 13, ...font.semibold },
  plaqueFoot: { color: colors.faint, fontSize: 12, ...font.medium },

  // Rivals: avatars with a count of dismissals.
  duels: { gap: space.md, paddingHorizontal: space.lg },
  duel: { width: 68, alignItems: 'center', gap: 2 },
  duelBadge: { position: 'absolute', right: -6, bottom: -2, minWidth: 26, height: 22, paddingHorizontal: 5, borderRadius: 11, backgroundColor: colors.danger, borderWidth: 2, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  duelBadgeText: { color: colors.surface, fontSize: 11, ...font.heavy, ...type.num },
  duelName: { color: colors.text, fontSize: 13, ...font.semibold, marginTop: 6 },
  duelSub: { color: colors.faint, fontSize: 11, ...font.medium, ...type.num },

  // Matches.
  recordRow: { flexDirection: 'row' },
  recordNum: { fontSize: 34, lineHeight: 40, ...font.heavy, letterSpacing: -1.2, ...type.num },
  monthHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingRight: 2 },
  monthRecord: { color: colors.faint, fontSize: 13, ...font.bold, ...type.num },
  group: { backgroundColor: colors.surface, borderRadius: 22, overflow: 'hidden' },
  groupHead: { color: colors.muted, fontSize: 15, ...font.semibold, marginBottom: space.sm, paddingHorizontal: 2 },
  colHeads: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm },
  colHead: { color: colors.faint, fontSize: 11, ...font.semibold, textAlign: 'right' },
  matchRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 60 },
  crestBadge: { position: 'absolute', right: -5, bottom: -4, borderRadius: 11, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.surface },
  matchOpp: { color: colors.text, fontSize: 15, ...font.semibold, marginLeft: 4 },
  hair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 64 },
  rowSub: { color: colors.faint, fontSize: 13, ...font.regular, marginTop: 1, marginLeft: 4 },
  figCol: { width: 62, alignItems: 'flex-end' },
  figColNarrow: { width: 48, alignItems: 'flex-end' },
  fig: { color: colors.text, fontSize: 19, ...font.heavy, letterSpacing: -0.5, ...type.num },
  figSub: { color: colors.faint, fontSize: 12, ...font.semibold, letterSpacing: 0 },
  figNone: { color: colors.faint, fontSize: 17, ...font.medium },
  none: { color: colors.muted, fontSize: 15, ...font.regular },
});
