import { Icon, type IconName } from '../../../components/Icon.tsx';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type TextStyle } from 'react-native';
import { AFTER_FLOOD, Flood, Glass, ScrollEdgeBar, useFloodEdge, FloodZone } from '../../../components/Glass.tsx';
import { ShareCardSheet } from '../../../components/ShareCard.tsx';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerAvatar } from '../../../components/Avatar.tsx';
import { OverEditSheet } from '../../../components/OverEditSheet.tsx';
import { AddPlayerSheet, PlayerEditSheet } from '../../../components/PlayerEditSheet.tsx';
import { ExportSheet } from '../../../components/ExportSheet.tsx';
import { canChangeResult, ResultSheet } from '../../../components/ResultSheet.tsx';
import { BallByBall, Partnerships, ChaseInsights, RunRace } from '../../../components/MatchCharts.tsx';
import { FallOfWickets, Manhattan, RunMix, sideColors } from '../../../components/ScoreCharts.tsx';
import { TeamCrest } from '../../../components/TeamCrest.tsx';
import { SeamDivider } from '../../../components/cricket.tsx';
import { StumpsScreen } from '../../../components/ErrorBoundary.tsx';
import { CountUp, Pulse, PopIn, Rise } from '../../../components/motion.tsx';
import { BallChip, Button, Card, IconButton, MetaPill, PressableScale, Screen, SectionLabel, Segmented, Sheet, useToast, WideHead } from '../../../components/ui.tsx';
import { Columns, Page, useLayout } from '../../../components/layout.tsx';
import { BOWLER_WICKETS, dismissal, fairBalls, matchState, oversText, playerName, replaceOver, retirements, setRetirement, type BatterLine, type BowlerLine, type InningsState, type MatchState } from '../../../engine/engine.ts';
import { isPlaceholder, keyFor, momChoices, playerOfTheMatch, type PlayerOfMatch } from '../../../engine/stats.ts';
import type { BallEvent, Match, Team } from '../../../engine/types.ts';
import { useMatch, useMatches } from '../../../store/matches.tsx';
import { useMatchFiles } from '../../../store/useMatchFiles.ts';
import { useAccess, useClubSync } from '../../../store/sync.tsx';
import { colors, radius, space, type, font, ink, FIELD } from '../../../theme.ts';



const econ = (runs: number, balls: number) => (balls ? ((runs * 6) / balls).toFixed(1) : '–');
const sr = (runs: number, balls: number) => (balls ? ((runs * 100) / balls).toFixed(1) : '–');

/** A side's name short enough for a tab: "Copan Strikers" v "Copan Royals" is Strikers v Royals. */
function shortSide(name: string, match: Match) {
  const words = match.teams.map((t) => t.name.trim().split(/\s+/));
  const shared = words[0].length > 1 && words[1].length > 1 && words[0][0].toLowerCase() === words[1][0].toLowerCase();
  return shared ? name.trim().split(/\s+/).slice(1).join(' ') : name.trim();
}

/** The innings' top scorer, if anyone scored. */
const topBatter = (s: InningsState): BatterLine | null => s.batters.reduce<BatterLine | null>((a, b) => (b.runs > (a?.runs ?? 0) ? b : a), null);
/** Most wickets, then fewest runs. */
const bestBowler = (s: InningsState): BowlerLine | null =>
  s.bowlers.filter((b) => b.balls > 0).reduce<BowlerLine | null>((a, b) => (!a || b.wickets > a.wickets || (b.wickets === a.wickets && b.runs < a.runs) ? b : a), null);

/** A hat-trick in the log: three wicket balls in a row by one bowler (wides and no-balls don't break it). */
function hatTricks(s: InningsState) {
  const run: Record<string, number> = {};
  const got: string[] = [];
  for (const d of s.log) {
    const id = d.bowler;
    if (!id) continue;
    const w = d.ball.wicket;
    if (w && BOWLER_WICKETS.includes(w.kind)) {
      run[id] = (run[id] ?? 0) + 1;
      if (run[id] === 3) got.push(id);
    } else if (d.ball.extra !== 'wide' && d.ball.extra !== 'noball') run[id] = 0;
  }
  return got;
}

/** The match's moments in a few words: milestones, five-fors, hat-tricks, the best stand, a close finish. */
function matchStory(match: Match, state: MatchState): { icon: IconName; text: string }[] {
  const out: { icon: IconName; text: string }[] = [];
  state.innings.forEach((s) => {
    s.batters.forEach((b) => {
      if (b.runs >= 100) out.push({ icon: 'ribbon', text: `${playerName(match, b.id)} hundred (${b.runs})` });
      else if (b.runs >= 50) out.push({ icon: 'flame', text: `${playerName(match, b.id)} fifty (${b.runs})` });
    });
    s.bowlers.forEach((b) => {
      if (b.wickets >= 5) out.push({ icon: 'ribbon', text: `${playerName(match, b.id)} five-for (${b.wickets}/${b.runs})` });
      else if (b.wickets === 3 || b.wickets === 4) out.push({ icon: 'flash', text: `${playerName(match, b.id)} ${b.wickets}/${b.runs}` });
    });
    hatTricks(s).forEach((id) => out.push({ icon: 'trophy', text: `Hat-trick: ${playerName(match, id)}` }));
  });
  const stands = state.innings.flatMap((s) => s.partnerships.map((p) => ({ p, s })));
  const best = stands.reduce<(typeof stands)[number] | null>((a, x) => (x.p.runs > (a?.p.runs ?? 0) ? x : a), null);
  if (best && best.p.runs >= 30) {
    const names = best.p.batters.filter((id): id is string => Boolean(id)).map((id) => playerName(match, id));
    out.push({ icon: 'people', text: `Best stand ${best.p.runs}: ${names.join(' & ')}` });
  }
  const mostSixes = state.innings.flatMap((s) => s.batters).reduce<BatterLine | null>((a, b) => (b.sixes > (a?.sixes ?? 0) ? b : a), null);
  if (mostSixes && mostSixes.sixes >= 3) out.push({ icon: 'rocket', text: `${mostSixes.sixes} sixes: ${playerName(match, mostSixes.id)}` });
  const b = state.innings[1];
  if (state.winner && b.status === 'done' && b.target !== null) {
    const close = state.winner === b.battingTeam.id ? allOutLeft(b) <= 1 && b.runs >= b.target : b.target - 1 - b.runs <= 5;
    if (close) out.push({ icon: 'timer', text: 'Went down to the wire' });
  }
  return out;
}
const allOutLeft = (s: InningsState) => Math.max(0, s.battingTeam.players.length - 1 - s.wickets);

/** A player's name on the card: opens their page, or in edit mode (`onEdit`) the sheet to rename or replace them. */
function PlayerLink({ match, team, id, style, after, onEdit }: { match: Match; team: Team; id: string; style: StyleProp<TextStyle>; after?: string; onEdit?: (id: string) => void }) {
  const base = playerName(match, id);
  const marks = `${match.captains?.[team.id] === id ? ' (c)' : ''}${match.keepers?.[team.id] === id ? ' †' : ''}${after ?? ''}`;
  const name = base;
  if (isPlaceholder(name) && !onEdit)
    return (
      <View style={styles.who}>
        <PlayerAvatar name="" size={24} />
        <Text numberOfLines={1} style={[style, { flexShrink: 1 }]}>
          {name + marks}
        </Text>
      </View>
    );
  return (
    <Pressable
      hitSlop={6}
      style={{ flexShrink: 1, minWidth: 0 }}
      accessibilityRole="button"
      accessibilityLabel={onEdit ? `Rename or replace ${name}` : name}
      onPress={() =>
        onEdit ? onEdit(id) : router.push({ pathname: '/player/[key]', params: { key: keyFor(team, team.players.find((p) => p.id === id) ?? { name }) } })
      }
    >
      {({ pressed }) => (
        <View style={[styles.who, pressed && { opacity: 0.6 }]}>
          <PlayerAvatar name={isPlaceholder(name) ? '' : name} size={24} />
          <Text numberOfLines={1} style={[style, { flexShrink: 1 }]}>
            {name}
            {marks}
          </Text>
          {onEdit && <Icon name="create-outline" size={13} color={colors.accentInk} style={{ marginLeft: 4 }} />}
        </View>
      )}
    </Pressable>
  );
}

/**
 * One innings in the scorer's book: its total, batting, fall of wickets and bowling. `part` draws just one of them, so
 * two columns can share the innings and `fill` stretches its card to the row. Runs and figures big, the rest small.
 */
function InningsCard({ match, s, part, fill, onPlayer }: { match: Match; s: InningsState; part?: 'batting' | 'fow' | 'bowling'; fill?: boolean; onPlayer?: (id: string) => void }) {
  const show = (p: 'batting' | 'fow' | 'bowling') => !part || part === p;
  const grow = fill ? { flex: 1 } : null;
  const extras = s.extras.wide + s.extras.noball + s.extras.bye + s.extras.legbye + s.extras.penalty;
  const yetToBat = s.battingTeam.players.filter((p) => !s.batters.some((b) => b.id === p.id));
  // Once the innings is over, whoever didn't get in never will.
  const over = s.status === 'done';
  const atCrease = [s.striker, s.nonStriker];
  const top = topBatter(s);
  const star = bestBowler(s);

  return (
    <>
      {show('batting') && (
        <View style={grow}>
          <View style={styles.totalRow}>
            <TeamCrest name={s.battingTeam.name} size={44} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={styles.totalTeam}>
                {s.battingTeam.name}
              </Text>
              <Text style={styles.totalSub}>
                {oversText(s.legalBalls)} ov · RR {econ(s.runs, s.legalBalls)}
              </Text>
            </View>
            <Text style={styles.total}>
              <CountUp value={s.runs} style={styles.total} />
              <Text style={styles.totalWk}>/{s.wickets}</Text>
            </Text>
          </View>

          <Card style={[styles.table, grow]}>
            <View style={styles.head}>
              <Text style={[styles.th, { flex: 1, textAlign: 'left' }]}>Batting</Text>
              <Text style={[styles.th, styles.colRuns]}>R</Text>
              <Text style={styles.th}>B</Text>
              <Text style={styles.th}>4s</Text>
              <Text style={styles.th}>6s</Text>
              <Text style={[styles.th, styles.wide]}>SR</Text>
            </View>
            {s.batters.map((b, i) => {
              const notOut = !b.out && !b.retired;
              const isTop = top?.id === b.id;
              return (
                <View key={b.id}>
                  {i > 0 && <View style={styles.sep} />}
                  <View style={styles.row} accessibilityLabel={`${playerName(match, b.id)}: ${b.runs}${notOut ? ' not out' : ''} off ${b.balls} balls, ${b.fours} fours, ${b.sixes} sixes. ${dismissal(match, b)}`}>
                    <View style={{ flex: 1, minWidth: 0, paddingRight: space.sm }}>
                      <View style={styles.nameRow}>
                        <PlayerLink match={match} team={s.battingTeam} id={b.id} style={styles.name} after={notOut && !over && atCrease.includes(b.id) ? '*' : undefined} onEdit={onPlayer} />
                        {isTop && <Icon name="star" size={12} color={colors.gold} style={{ marginLeft: 5 }} accessibilityLabel="Top scorer" />}
                      </View>
                      <Text numberOfLines={1} style={[styles.how, styles.howIndent, notOut && { color: colors.muted }]}>
                        {dismissal(match, b)}
                      </Text>
                    </View>
                    <View style={styles.colRuns}>
                      <Text style={[styles.runs, isTop && { color: colors.gold }]}>
                        {b.runs}
                        {notOut ? <Text style={styles.runsStar}>*</Text> : null}
                      </Text>
                    </View>
                    <Text style={styles.td}>{b.balls}</Text>
                    <Text style={styles.td}>{b.fours}</Text>
                    <Text style={styles.td}>{b.sixes}</Text>
                    <Text style={[styles.td, styles.wide, styles.srText]}>{sr(b.runs, b.balls)}</Text>
                  </View>
                </View>
              );
            })}
            <View style={styles.sepFull} />
            <View style={styles.footRow}>
              <Text style={styles.footLabel}>Extras</Text>
              <Text style={[styles.how, { flex: 1, marginTop: 0 }]} numberOfLines={1}>
                wd {s.extras.wide} · nb {s.extras.noball} · b {s.extras.bye} · lb {s.extras.legbye}
                {s.extras.penalty ? ` · pen ${s.extras.penalty}` : ''}
              </Text>
              <Text style={styles.footNum}>{extras}</Text>
            </View>
            <View style={styles.footRow}>
              <Text style={[styles.footLabel, { color: colors.text, flex: 1 }]}>Total</Text>
              <Text style={styles.totalNum}>
                {s.runs}
                <Text style={{ color: colors.faint }}>/{s.wickets}</Text>
              </Text>
            </View>
            {yetToBat.length > 0 && (
              <View style={[styles.footRow, { alignItems: 'flex-start', paddingBottom: space.md }]}>
                <Text style={[styles.how, { marginTop: 0 }]}>
                  <Text style={{ color: colors.muted, ...font.semibold }}>{over ? 'Did not bat  ' : 'Yet to bat  '}</Text>
                  {yetToBat.map((p) => p.name).join(', ')}
                </Text>
              </View>
            )}
          </Card>
        </View>
      )}

      {show('fow') && (
        <View style={grow}>
          <FallOfWickets match={match} s={s} />
        </View>
      )}

      {show('bowling') && (
        <View style={grow}>
          <Card style={[styles.table, { marginTop: space.lg }, grow]}>
            <View style={styles.head}>
              <Text style={[styles.th, { flex: 1, textAlign: 'left' }]}>Bowling</Text>
              <Text style={[styles.th, styles.colFig]}>W–R</Text>
              <Text style={[styles.th, { width: 32 }]}>O</Text>
              <Text style={[styles.th, { width: 22 }]}>M</Text>
              <Text style={[styles.th, styles.wide]}>Econ</Text>
            </View>
            {s.bowlers.map((b, i) => {
              const isBest = star?.id === b.id && (b.wickets > 0 || s.bowlers.length === 1);
              return (
                <View key={b.id}>
                  {i > 0 && <View style={styles.sep} />}
                  <View style={styles.row} accessibilityLabel={`${playerName(match, b.id)}: ${b.wickets} for ${b.runs} off ${oversText(b.balls)} overs, ${b.maidens} maidens`}>
                    <View style={{ flex: 1, minWidth: 0, paddingRight: space.sm }}>
                      <View style={styles.nameRow}>
                        <PlayerLink match={match} team={s.bowlingTeam} id={b.id} style={styles.name} onEdit={onPlayer} />
                        {isBest && <Icon name="star" size={12} color={colors.gold} style={{ marginLeft: 5 }} accessibilityLabel="Best bowler" />}
                      </View>
                      {(b.wides > 0 || b.noballs > 0) && (
                        <Text style={[styles.how, styles.howIndent]} numberOfLines={1}>
                          {b.wides} wd · {b.noballs} nb
                        </Text>
                      )}
                    </View>
                    <Text style={[styles.colFig, styles.fig, b.wickets > 0 && { color: isBest ? colors.gold : colors.text }]}>
                      {b.wickets}
                      <Text style={styles.figRuns}>–{b.runs}</Text>
                    </Text>
                    <Text style={[styles.td, { width: 32 }]}>{oversText(b.balls)}</Text>
                    <Text style={[styles.td, { width: 22 }]}>{b.maidens}</Text>
                    <Text style={[styles.td, styles.wide, styles.srText]}>{econ(b.runs, b.balls)}</Text>
                  </View>
                </View>
              );
            })}
            {s.bowlers.length === 0 && <Text style={[styles.how, { padding: space.lg }]}>No overs bowled yet</Text>}
          </Card>
        </View>
      )}
    </>
  );
}

/** A round glass button on the flood: back, share, options. */
function FloodButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <PressableScale accessibilityLabel={label} scaleTo={0.9} hitSlop={6} onPress={onPress}>
      <Glass tone="onColor" style={styles.floodButton}>
        <Icon name={icon} size={20} color="#FFFFFF" />
      </Glass>
    </PressableScale>
  );
}

/** A small round button on the scroll-edge bar. */
function EdgeButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <PressableScale accessibilityLabel={label} scaleTo={0.88} hitSlop={6} onPress={onPress} style={styles.edgeButton}>
      <Icon name={icon} size={17} color={colors.text} />
    </PressableScale>
  );
}

/**
 * The result on the sides' colours: who won and how in two tones, both totals facing off with their crests in glass,
 * the facts as pills and the Man of the Match as a glass chip. `top` is the row of buttons over it on a phone.
 */
function ResultHero({
  match,
  state,
  mom,
  canCall,
  admin,
  onCall,
  onPickMom,
  wide,
  top,
}: {
  match: Match;
  state: MatchState;
  mom: PlayerOfMatch | null;
  canCall: boolean;
  admin: boolean;
  onCall: () => void;
  onPickMom: () => void;
  wide: boolean;
  top?: ReactNode;
}) {
  const date = new Date(match.createdAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const tossTeam = match.teams.find((t) => t.id === match.toss.winner)?.name;
  const sides = state.innings.slice(0, 2);
  const live = !state.result;

  // The result reads in two tones: who, then how ("won by 6 runs").
  const winner = state.winner ? match.teams.find((t) => t.id === state.winner)?.name : undefined;
  const result = state.result ?? 'Live · match in progress';
  const [who, how] = winner && result.startsWith(winner) ? [winner, result.slice(winner.length).trim()] : [result, ''];

  return (
    <View style={styles.hero}>
      {top}
      <View style={styles.metaRow}>
        <MetaPill onTint icon="calendar-outline" label={date} />
        <MetaPill onTint icon="time-outline" label={`${match.rules.overs} overs`} />
        {match.series && <MetaPill onTint icon="trophy" label={`${match.series.name} · match ${match.series.number} of ${match.series.of}`} />}
      </View>

      <View style={styles.resultRow}>
        {live ? (
          <View style={{ paddingTop: 16 }}>
            <Pulse color="#FFFFFF" size={9} />
          </View>
        ) : null}
        <Text style={[styles.resultWho, wide && { fontSize: 44, lineHeight: 48 }]} accessibilityRole="header">
          {who}
          {how ? <Text style={styles.resultHow}>{`\n${how}`}</Text> : null}
        </Text>
        {state.result && canCall && (
          <PressableScale accessibilityLabel="Change the result" hitSlop={6} onPress={onCall} style={styles.floodPill}>
            <Text style={styles.floodPillText}>Change</Text>
          </PressableScale>
        )}
      </View>

      <View style={styles.faceOff}>
        {sides.map((inn, i) => {
          const started = match.innings[i].events.length > 0;
          const won = state.winner === inn.battingTeam.id;
          return (
            <Fragment key={i}>
              {i === 1 && <Text style={styles.vsText}>v</Text>}
              <Rise index={i + 1} style={[styles.side, !won && state.winner ? { opacity: 0.74 } : null]}>
                <View>
                  <Glass tone="onColor" style={[styles.crestDisc, wide && { width: 112, height: 112, borderRadius: 56 }]}>
                    <TeamCrest name={inn.battingTeam.name} size={wide ? 64 : 52} />
                  </Glass>
                  {won && (
                    <PopIn delay={700} style={styles.winBadge}>
                      <Icon name="trophy" size={13} color={colors.onAccent} accessibilityLabel="Winner" />
                    </PopIn>
                  )}
                </View>
                <Text style={styles.sideName} numberOfLines={2}>
                  {inn.battingTeam.name}
                </Text>
                {started ? (
                  <>
                    <Text style={[styles.score, wide && { fontSize: 84, lineHeight: 88, letterSpacing: -3.4 }]} numberOfLines={1} adjustsFontSizeToFit>
                      <CountUp value={inn.runs} style={[styles.score, wide && { fontSize: 84, lineHeight: 88, letterSpacing: -3.4 }]} />
                      <Text style={styles.scoreWk}>/{inn.wickets}</Text>
                    </Text>
                    <Text style={styles.sideOvers}>
                      {oversText(inn.legalBalls)} of {match.rules.overs} overs
                    </Text>
                  </>
                ) : (
                  <Text style={[styles.sideOvers, { marginTop: space.md }]}>Yet to bat</Text>
                )}
              </Rise>
            </Fragment>
          );
        })}
      </View>

      {mom && (
        <Glass tone="onColor" style={[styles.momChip, wide && { alignSelf: 'flex-start', minWidth: 440 }]}>
          <PressableScale
            scaleTo={0.98}
            disabled={isPlaceholder(mom.name)}
            dimWhenDisabled={false}
            onPress={() => router.push({ pathname: '/player/[key]', params: { key: mom.key } })}
            accessibilityLabel={`Man of the Match: ${mom.name}, ${mom.team}, ${mom.summary}`}
            wrapStyle={{ flex: 1, minWidth: 0 }}
            style={styles.momMain}
          >
            <View>
              <PlayerAvatar name={mom.name} size={44} />
              <View style={styles.momStar}>
                <Icon name="star" size={11} color={colors.gold} />
              </View>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.momLabel} numberOfLines={1}>
                Man of the Match{match.mom ? ' · picked by hand' : ''}
              </Text>
              <Text style={styles.momName} numberOfLines={1}>
                {mom.name}
              </Text>
              <Text style={styles.momSum} numberOfLines={1}>
                {mom.team} · {mom.summary}
              </Text>
            </View>
          </PressableScale>
          {admin && (
            <PressableScale accessibilityLabel="Change the Man of the Match" hitSlop={6} onPress={onPickMom} style={styles.floodPill}>
              <Text style={styles.floodPillText}>Change</Text>
            </PressableScale>
          )}
        </Glass>
      )}

      {(state.innings.length > 2 || tossTeam) && (
        <View style={{ gap: 4 }}>
          {state.innings.length > 2 && (
            <Text style={styles.heroNote}>
              Super over: {state.innings.slice(2).map((inn) => `${shortSide(inn.battingTeam.name, match)} ${inn.runs}/${inn.wickets}`).join(' · ')}
            </Text>
          )}
          {tossTeam && (
            <Text style={styles.heroNote}>
              {tossTeam} won the toss and chose to {match.toss.choice}.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

/** The row of tabs as one pill bar: summary, each innings, the charts and the commentary. Scrolls if it runs over. */
function TabBar({ tabs, value, onChange }: { tabs: { value: string; label: string; sub?: string; icon?: IconName }[]; value: string; onChange: (v: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsBleed} contentContainerStyle={styles.tabsScroll} accessibilityRole="tablist">
      <View style={styles.tabs}>
        {tabs.map((t) => {
          const on = t.value === value;
          return (
            <PressableScale
              key={t.value}
              accessibilityLabel={t.label}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              scaleTo={0.95}
              onPress={() => onChange(t.value)}
              style={[styles.tab, on && styles.tabOn]}
            >
              <View style={{ alignItems: 'center' }}>
                <Text style={[styles.tabText, on && styles.tabTextOn]} numberOfLines={1}>
                  {t.label}
                </Text>
                {t.sub ? (
                  <Text style={[styles.tabSub, on && { color: colors.bg, opacity: 0.7 }]} numberOfLines={1}>
                    {t.sub}
                  </Text>
                ) : null}
              </View>
            </PressableScale>
          );
        })}
      </View>
    </ScrollView>
  );
}

/** One row of the options menu. */
function MenuRow({ icon, title, sub, onPress, danger, label }: { icon: IconName; title: string; sub: string; onPress: () => void; danger?: boolean; label: string }) {
  return (
    <PressableScale scaleTo={0.98} accessibilityLabel={label} onPress={onPress} style={styles.menuRow}>
      <View style={[styles.menuIcon, danger && { backgroundColor: colors.dangerDim }]}>
        <Icon name={icon} size={20} color={danger ? colors.danger : colors.accentInk} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.menuTitle, danger && { color: colors.danger }]}>{title}</Text>
        <Text style={styles.menuSub}>{sub}</Text>
      </View>
      <Icon name="chevron-forward" size={16} color={colors.faint} />
    </PressableScale>
  );
}

/** One star of the match as a bento tile: their face with their side's crest, what they did, the figure big. */
function StarTile({ name, team, kind, big, small, foot, onPress, label }: { name: string; team: string; kind: 'bat' | 'bowl'; big: string; small: string; foot: string; onPress: () => void; label: string }) {
  return (
    <PressableScale scaleTo={0.97} wrapStyle={{ flex: 1, minWidth: 0 }} onPress={onPress} accessibilityLabel={label} style={styles.starTile}>
      <View style={styles.starTop}>
        <View>
          <PlayerAvatar name={name} size={42} />
          <View style={styles.starCrest}>
            <TeamCrest name={team} size={18} />
          </View>
        </View>
        <Icon name={kind === 'bat' ? 'cricket' : 'baseball'} size={15} color={colors.faint} />
      </View>
      <Text style={styles.starName} numberOfLines={1}>
        {name}
      </Text>
      <Text style={styles.starBig} numberOfLines={1}>
        {big}
        <Text style={styles.starSmall}> {small}</Text>
      </Text>
      <Text style={styles.starFoot} numberOfLines={1}>
        {foot}
      </Text>
    </PressableScale>
  );
}

/** How each innings was built: its stands end to end in the side's colour, as long as the runs they added. */
function Stands({ match, state }: { match: Match; state: MatchState }) {
  const list = state.innings.slice(0, 2).filter((s, i) => match.innings[i].events.length > 0);
  if (!list.length) return null;
  const most = Math.max(1, ...list.map((s) => s.runs));
  return (
    <Card style={styles.standsCard}>
      {list.map((s, k) => {
        const c = sideColors([s.battingTeam.name])[0];
        const stands = s.partnerships.filter((p) => p.runs > 0);
        return (
          <View key={k} style={{ gap: 6 }} accessibilityLabel={`${s.battingTeam.name} stands: ${stands.map((p) => p.runs).join(', ')}`}>
            <View style={styles.standsHead}>
              <TeamCrest name={s.battingTeam.name} size={18} />
              <Text style={styles.standsTeam} numberOfLines={1}>
                {shortSide(s.battingTeam.name, match)}
              </Text>
              <Text style={styles.standsTotal}>
                {s.runs}
                <Text style={{ color: colors.faint }}>/{s.wickets}</Text>
              </Text>
            </View>
            <View style={styles.standsTrack}>
              <View style={[styles.standsBar, { width: `${(s.runs / most) * 100}%` }]}>
                {stands.map((p, i) => (
                  <View key={i} style={[styles.standSeg, { flex: p.runs, backgroundColor: c, opacity: i % 2 ? 0.55 : 1 }]}>
                    {p.runs / Math.max(1, s.runs) > 0.09 && <Text style={styles.standText}>{p.runs}</Text>}
                  </View>
                ))}
              </View>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

/** The Summary tab: the stars as bento tiles, the moments that turned it, how each innings was built, the run race. */
function SummaryTab({ match, state }: { match: Match; state: MatchState; wide: boolean }) {
  const story = matchStory(match, state);
  const open = (team: Team, id: string) => {
    const p = team.players.find((x) => x.id === id);
    router.push({ pathname: '/player/[key]', params: { key: keyFor(team, p ?? { name: playerName(match, id) }) } });
  };
  // Each innings as a pair of tiles: its top scorer, and the best bowler against it.
  const leaders = state.innings.slice(0, 2).flatMap((s, i) => {
    if (!match.innings[i].events.length) return [];
    const bat = topBatter(s);
    const bowl = bestBowler(s);
    if (!bat && !bowl) return [];
    return [
      <View key={i} style={styles.bentoRow}>
        {bat && (
          <StarTile
            kind="bat"
            name={playerName(match, bat.id)}
            team={s.battingTeam.name}
            big={`${bat.runs}${bat.out ? '' : '*'}`}
            small={`(${bat.balls})`}
            foot={`${bat.fours}×4 · ${bat.sixes}×6 · SR ${sr(bat.runs, bat.balls)}`}
            onPress={() => open(s.battingTeam, bat.id)}
            label={`Top scorer: ${playerName(match, bat.id)}, ${bat.runs} off ${bat.balls}`}
          />
        )}
        {bowl && (
          <StarTile
            kind="bowl"
            name={playerName(match, bowl.id)}
            team={s.bowlingTeam.name}
            big={`${bowl.wickets}–${bowl.runs}`}
            small={`(${oversText(bowl.balls)})`}
            foot={`Econ ${econ(bowl.runs, bowl.balls)}${bowl.maidens ? ` · ${bowl.maidens}M` : ''}`}
            onPress={() => open(s.bowlingTeam, bowl.id)}
            label={`Best bowler: ${playerName(match, bowl.id)}, ${bowl.wickets} for ${bowl.runs}`}
          />
        )}
      </View>,
    ];
  });
  if (!match.innings[0].events.length) return <Text style={styles.empty}>The match hasn’t started yet.</Text>;
  const left = (
    <View>
      <SectionLabel flush sub="of the match">
        Stars
      </SectionLabel>
      <View style={{ gap: space.sm }}>{leaders}</View>
      {story.length > 0 && (
        <>
          <SectionLabel>Moments</SectionLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.storyBleed} contentContainerStyle={styles.storyRow}>
            {story.map((c, i) => (
              <PopIn key={c.text} delay={150 + i * 90} turn={0}>
                <View style={styles.storyTile}>
                  <View style={styles.storyIcon}>
                    <Icon name={c.icon} size={15} color={colors.gold} />
                  </View>
                  <Text style={styles.storyText} numberOfLines={3}>
                    {c.text}
                  </Text>
                </View>
              </PopIn>
            ))}
          </ScrollView>
        </>
      )}
      <SectionLabel sub="stand by stand">Innings</SectionLabel>
      <Stands match={match} state={state} />
    </View>
  );
  return (
    <Columns weights={[1, 1]} gap={space.lg}>
      {left}
      <View>
        <RunRace state={state} />
      </View>
    </Columns>
  );
}
/** Every over with its bowlers and balls; tap one to rewrite it. */
function OversEditor({ match, s, inningsIndex, onOpen }: { match: Match; s: InningsState; inningsIndex: number; onOpen: (over: number) => void }) {
  const events = match.innings[inningsIndex].events;
  const lastOver = s.overs.reduce((n, o, i) => (o.length ? i : n), 0);
  return (
    <>
      <SectionLabel sub="tap one to edit it">Overs</SectionLabel>
      <Card style={{ padding: 0 }}>
        {s.overs.map((balls, o) => {
          if (balls.length === 0) return null;
          const fair = fairBalls(match.rules, balls.map((b) => events[b.event!] as BallEvent));
          const off = o !== lastOver && fair !== 6;
          return (
            <PressableScale key={o} scaleTo={0.98} accessibilityLabel={`Edit over ${o + 1}`} onPress={() => onOpen(o)} style={styles.editOver}>
              <View style={styles.editOverHead}>
                <Text style={styles.editOverTitle} numberOfLines={1}>
                  Over {o + 1} · {(s.overBowlers[o] ?? []).map((id) => playerName(match, id)).join(' → ') || 'no bowler'} · {s.overTotals[o]?.runs ?? 0} runs
                </Text>
                <Icon name="create-outline" size={16} color={colors.accentInk} />
              </View>
              <View style={styles.editBalls}>
                {balls.map((b, i) => (
                  <BallChip key={i} ball={b} />
                ))}
              </View>
              {off && <Text style={styles.offNote}>{fair} fair balls: tap to make it 6</Text>}
            </PressableScale>
          );
        })}
      </Card>
    </>
  );
}

/** Every batter who retired in the innings: switch each between retired hurt and retired out. */
function RetirementsEditor({ match, inningsIndex, onChange }: { match: Match; inningsIndex: number; onChange: (eventIndex: number, out: boolean) => void }) {
  const list = retirements(match, inningsIndex);
  return (
    <>
      <SectionLabel>Retirements</SectionLabel>
      <Card style={{ gap: space.md }}>
        {list.length === 0 ? (
          <Text style={styles.namesHint}>
            Nobody retired. If a wicket was really a retirement, tap its over above, tap the ball, and pick Retired hurt or Retired out.
          </Text>
        ) : (
          <>
            <Text style={styles.namesHint}>Retired hurt can bat again. Retired out is a wicket.</Text>
            {list.map((r) => (
              <View key={r.event} style={{ gap: 8 }}>
                <Text style={styles.namesTeam}>
                  {playerName(match, r.batter)} <Text style={{ color: colors.faint }}>· after {r.over} overs</Text>
                </Text>
                <Segmented
                  value={r.out ? 'out' : 'hurt'}
                  onChange={(v) => v !== (r.out ? 'out' : 'hurt') && onChange(r.event, v === 'out')}
                  options={[
                    { value: 'hurt', label: 'Retired hurt' },
                    { value: 'out', label: 'Retired out' },
                  ]}
                />
              </View>
            ))}
          </>
        )}
      </Card>
    </>
  );
}

/** Pick the Man of the Match by hand, or leave it to Crease. Everyone who played, biggest impact first. */
function MomSheet({ match, visible, onClose, onPick }: { match: Match; visible: boolean; onClose: () => void; onPick: (id: string | undefined) => void }) {
  if (!visible) return null;
  const auto = playerOfTheMatch({ ...match, mom: undefined });
  const choices = momChoices(match);
  return (
    <Sheet visible onClose={onClose} title="Man of the Match">
      <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: space.sm, paddingBottom: space.md }}>
        <PressableScale scaleTo={0.98} onPress={() => onPick(undefined)} style={[styles.momPick, !match.mom && styles.momPickOn]}>
          <Icon name="sparkles" size={18} color={colors.accentInk} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.momPickName}>Let Crease pick</Text>
            <Text style={styles.momLine} numberOfLines={1}>
              {auto ? `${auto.name} · ${auto.team}` : 'Nobody yet'}
            </Text>
          </View>
          {!match.mom && <Icon name="checkmark-circle" size={20} color={colors.accentInk} />}
        </PressableScale>
        <Text style={styles.momHint}>
          Crease picks the biggest impact on the winning side: runs (more for scoring fast), 20 a wicket, 5 a maiden, 8 a
          catch or run out, and runs saved or given away against the match’s scoring rate. Someone on the losing side gets
          it only for half as much again.
        </Text>
        {choices.map((c) => (
          <PressableScale key={c.id} scaleTo={0.98} onPress={() => onPick(c.id)} style={[styles.momPick, match.mom === c.id && styles.momPickOn]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.momPickName} numberOfLines={1}>
                {c.name}
              </Text>
              <Text style={styles.momLine} numberOfLines={1}>
                {c.team} · {c.summary}
              </Text>
            </View>
            {match.mom === c.id && <Icon name="checkmark-circle" size={20} color={colors.accentInk} />}
          </PressableScale>
        ))}
      </ScrollView>
    </Sheet>
  );
}

/**
 * Both sides' XIs, everyone in them, batted or not: tap one to rename them or put someone else in their place, or add
 * someone left out of a side.
 */
function PlayersEditor({ match, onPick, onAdd }: { match: Match; onPick: (playerId: string) => void; onAdd: (teamId: string) => void }) {
  return (
    <>
      <SectionLabel>Players</SectionLabel>
      <Card style={{ gap: space.md }}>
        <Text style={styles.namesHint}>Tap a player to rename or replace them. Their balls and stats follow. Add anyone left out, then give them their overs.</Text>
        {match.teams.map((t) => (
          <View key={t.id} style={{ gap: space.xs }}>
            <Text style={styles.namesTeam}>{t.name}</Text>
            {t.players
              .filter((p) => !(p.common && t !== match.teams[0]))
              .map((p) => (
                <PressableScale
                  key={p.id}
                  scaleTo={0.98}
                  accessibilityRole="button"
                  accessibilityLabel={`Rename or replace ${p.name}`}
                  onPress={() => onPick(p.id)}
                  style={styles.playerRow}
                >
                  <PlayerAvatar name={isPlaceholder(p.name) ? '' : p.name} size={28} />
                  <Text style={styles.playerRowName} numberOfLines={1}>
                    {p.name}
                    {p.common ? <Text style={styles.playerRowNote}>  both sides</Text> : null}
                  </Text>
                  <Icon name="chevron-forward" size={16} color={colors.faint} />
                </PressableScale>
              ))}
            <PressableScale scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`Add a player to ${t.name}`} onPress={() => onAdd(t.id)} style={styles.playerRow}>
              <View style={styles.addIcon}>
                <Icon name="person-add-outline" size={15} color={colors.accentInk} />
              </View>
              <Text style={[styles.playerRowName, { color: colors.accentInk }]}>Add a player</Text>
            </PressableScale>
          </View>
        ))}
      </Card>
    </>
  );
}

export default function Scorecard() {
  // `edit=1` opens straight into editing (from the finished match's options), on the first innings.
  const { id, edit } = useLocalSearchParams<{ id: string; edit?: string }>();
  const { match, saveMatch, ready } = useMatch(id);
  // Only the admin changes a scorecard, picks the Man of the Match or deletes a match.
  const access = useAccess();
  const { admin } = access;
  const { deleteMatch, matches } = useMatches();
  // Signed in to the club, a delete goes to everyone's phone.
  const { user } = useClubSync();
  const [deleting, setDeleting] = useState(false);
  const [editMode, setEditMode] = useState(edit === '1');
  const [editingOver, setEditingOver] = useState<number | null>(null);
  // The player being renamed or replaced (an id), from the card or the players list in edit mode.
  const [editingPlayer, setEditingPlayer] = useState<string | null>(null);
  // The side someone is being added to (a team id).
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [pickingMom, setPickingMom] = useState(false);
  const [callingResult, setCallingResult] = useState(false);
  const [menu, setMenu] = useState(false);
  const insets = useSafeAreaInsets();
  const edge = useFloodEdge(insets.top + 880);
  const [tab, setTab] = useState<string | null>(edit === '1' ? '0' : null);
  const [talk, setTalk] = useState<string | null>(null);
  const toast = useToast();
  const { exportAs } = useMatchFiles(toast.show);
  const [exporting, setExporting] = useState<Match[] | null>(null);
  const layout = useLayout();
  const { wide } = layout;
  const [sharing, setSharing] = useState(false);
  // The phone's page scrolls under a glass bar; once the tabs reach it, a copy of them settles under the bar.
  const scrollY = useRef(new Animated.Value(0)).current;
  const [tabY, setTabY] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [stuck, setStuck] = useState(false);
  // Changing tab brings the new tab's top back under the tab bar, rather than landing halfway down it.
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const scrolledTo = useRef(0);
  const [wideTabY, setWideTabY] = useState(0);

  if (!match)
    return ready ? (
      <StumpsScreen
        kicker="Match not found"
        title="That match isn’t on the scorecard"
        body="It may have been deleted. Your other matches are all still here."
        action="Go home"
        onAction={() => router.replace('/')}
      />
    ) : (
      <Screen>{null}</Screen>
    );
  const state = matchState(match);
  const mom = state.result ? playerOfTheMatch(match) : null;
  // A finished match opens on its summary; one still being played on the innings in progress.
  const shown = tab ?? (state.result ? 'summary' : String(state.current));
  const isInnings = /^\d+$/.test(shown);
  const idx = isInnings ? Number(shown) : 0;
  const s = state.innings[idx];
  const started = match.innings[idx].events.length > 0;
  const talkIdx = Number(talk ?? (state.current > 1 ? 1 : state.innings[1].legalBalls ? 1 : 0));
  const pad = wide ? layout.gutter : space.lg;

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const pickTab = (v: string) => {
    setTab(v);
    const top = wide ? wideTabY : tabY - (insets.top + 48);
    if (top > 0 && scrolledTo.current > top) scrollRef.current?.scrollTo({ y: top, animated: false });
  };
  const startEdit = () => {
    setEditMode(true);
    if (!isInnings) setTab(String(Math.min(state.current, state.innings.length - 1)));
  };
  const tools = (
    <>
      {admin && editMode && <IconButton icon="checkmark" label="Done editing" onPress={() => setEditMode(false)} />}
      {state.result && <IconButton icon="share-outline" label="Share result picture" onPress={() => setSharing(true)} />}
      <PressableScale accessibilityLabel="Match options" scaleTo={0.95} onPress={() => setMenu(true)} style={styles.options}>
        <Icon name="ellipsis-horizontal" size={18} color={colors.text} />
        <Text style={styles.optionsText}>Options</Text>
      </PressableScale>
    </>
  );
  const names = <PlayersEditor match={match} onPick={setEditingPlayer} onAdd={setAddingTo} />;

  const tabs = [
    { value: 'summary', label: 'Summary' },
    ...state.innings.slice(0, 2).map((inn, i) => ({ value: String(i), label: shortSide(inn.battingTeam.name, match) })),
    ...state.innings.slice(2).map((inn, i) => ({ value: String(i + 2), label: `Super over · ${shortSide(inn.battingTeam.name, match)}` })),
    { value: 'insights', label: 'Insights' },
    { value: 'commentary', label: 'Commentary' },
  ];

  const empty = <Text style={styles.empty}>{s.battingTeam.name} haven’t batted yet.</Text>;
  let body: ReactNode;
  if (shown === 'summary') body = <SummaryTab match={match} state={state} wide={wide} />;
  else if (shown === 'insights')
    body = match.innings[0].events.length ? (
      <Columns weights={[1, 1]} gap={space.lg}>
        <View>
          <RunRace state={state} />
          <Manhattan state={state} />
        </View>
        <View>
          <ChaseInsights match={match} state={state} />
          <RunMix state={state} />
        </View>
      </Columns>
    ) : (
      <Text style={styles.empty}>Charts appear once the match is under way.</Text>
    );
  else if (shown === 'commentary') {
    const cs = state.innings[talkIdx];
    body = (
      <>
        <Segmented
          multiline
          value={String(talkIdx)}
          onChange={setTalk}
          options={state.innings.map((inn, i) => ({ value: String(i), label: i < 2 ? inn.battingTeam.name : `Super over · ${shortSide(inn.battingTeam.name, match)}` }))}
        />
        {match.innings[talkIdx].events.length > 0 ? (
          <Columns weights={[3, 2]} gap={space.lg}>
            <BallByBall match={match} s={cs} initial={6} />
            <View>
              <FallOfWickets match={match} s={cs} />
              <Partnerships match={match} s={cs} />
            </View>
          </Columns>
        ) : (
          <Text style={styles.empty}>{cs.battingTeam.name} haven’t batted yet.</Text>
        )}
      </>
    );
  } else if (!started) body = empty;
  else if (editMode && admin)
    body = (
      <>
        <View style={styles.editHint}>
          <Icon name="create-outline" size={16} color={colors.accentInk} />
          <Text style={styles.editHintText}>
            Editing. Tap any over below to change its balls, add or take some away, or say who bowled them (a new bowler
            mid-over takes over from the ball they started). Every over keeps its 6 fair balls. Tap a player to rename or
            replace them, or add someone left out and give them their overs.{' '}
            {wide ? 'Retirements are under the overs, the full XIs under the card.' : 'Retirements and the full XIs are at the bottom.'}
          </Text>
        </View>
        {/* A tablet or laptop: the card and the players' names on the left, the overs and retirements beside them. */}
        <Columns weights={[1, 1]} gap={space.lg}>
          <View>
            <InningsCard match={match} s={s} onPlayer={setEditingPlayer} />
            {wide && names}
          </View>
          <View>
            <OversEditor match={match} s={s} inningsIndex={idx} onOpen={setEditingOver} />
            <RetirementsEditor
              match={match}
              inningsIndex={idx}
              onChange={(eventIndex, out) => {
                const fixed = setRetirement(match, idx, eventIndex, out);
                if (typeof fixed === 'string') return toast.show(fixed, 'info');
                saveMatch(fixed);
                const r = retirements(fixed, idx).find((x) => x.event === eventIndex)!;
                toast.show(`${playerName(match, r.batter)} is now retired ${out ? 'out' : 'hurt'}`, 'success');
              }}
            />
            {!wide && names}
          </View>
        </Columns>
      </>
    );
  else if (wide)
    // The batting card and the fall of wickets on the left; bowling and the stands beside them.
    body = (
      <Columns weights={[3, 2]} gap={space.lg}>
        <View>
          <InningsCard match={match} s={s} part="batting" />
          <InningsCard match={match} s={s} part="fow" />
        </View>
        <View>
          <InningsCard match={match} s={s} part="bowling" />
          <Partnerships match={match} s={s} />
        </View>
      </Columns>
    );
  else
    body = (
      <>
        <InningsCard match={match} s={s} />
        <Partnerships match={match} s={s} />
      </>
    );

  const sheets = (
    <>
        <Sheet visible={menu} onClose={() => setMenu(false)} title="Match options">
          <View style={{ gap: space.sm }}>
            {admin && (
              <MenuRow
                icon="create-outline"
                label={editMode ? 'Done editing' : 'Edit scorecard'}
                title={editMode ? 'Finish editing' : 'Edit scorecard'}
                sub="Fix a ball, an over, a bowler or a name."
                onPress={() => {
                  setMenu(false);
                  if (editMode) setEditMode(false);
                  else startEdit();
                }}
              />
            )}
            {state.result && canChangeResult(match, access) && (
              <MenuRow
                icon="flag-outline"
                label="Change the result"
                title="Change the result"
                sub="Call it on the score, a draw or a forfeit."
                onPress={() => {
                  setMenu(false);
                  setCallingResult(true);
                }}
              />
            )}
            <MenuRow
              icon="download-outline"
              label="Export match"
              title="Export match"
              sub="A PDF scorecard, or a match file."
              onPress={() => {
                setMenu(false);
                setExporting([match]);
              }}
            />
            {admin && (
              <>
                <SeamDivider color={ink(0.14)} style={{ marginVertical: space.xs }} />
                <MenuRow
                  icon="trash-outline"
                  danger
                  label="Delete this match"
                  title="Delete this match"
                  sub="Removes its runs and wickets from the stats."
                  onPress={() => {
                    setMenu(false);
                    setDeleting(true);
                  }}
                />
              </>
            )}
          </View>
        </Sheet>
        <ExportSheet
          visible={exporting !== null}
          matches={exporting ?? []}
          onClose={() => setExporting(null)}
          onExport={(format, chosen) => {
            setExporting(null);
            exportAs(format, chosen);
          }}
        />
        <OverEditSheet
          match={match}
          s={s}
          inningsIndex={idx}
          over={editingOver}
          onClose={() => setEditingOver(null)}
          onSave={(draft) => {
            if (editingOver === null) return;
            const fixed = replaceOver(match, idx, editingOver, draft);
            if (typeof fixed === 'string') return fixed;
            saveMatch(fixed);
            setEditingOver(null);
            const now = matchState(fixed).result;
            if (now !== state.result) toast.show(now ? `Over saved. Result now: ${now}` : 'Over saved. The match isn’t finished any more: carry on scoring it.', 'info');
            else toast.show(`Over ${editingOver + 1} saved`, 'success');
          }}
        />
        {admin && editingPlayer && (
          <PlayerEditSheet
            key={editingPlayer}
            match={match}
            playerId={editingPlayer}
            onClose={() => setEditingPlayer(null)}
            onSave={(next, message) => {
              saveMatch(next);
              setEditingPlayer(null);
              toast.show(message, 'success');
            }}
          />
        )}
        {admin && addingTo && (
          <AddPlayerSheet
            key={addingTo}
            match={match}
            teamId={addingTo}
            onClose={() => setAddingTo(null)}
            onSave={(next, message) => {
              saveMatch(next);
              setAddingTo(null);
              toast.show(message, 'success');
            }}
          />
        )}
        <ResultSheet
          match={match}
          visible={callingResult}
          onClose={() => setCallingResult(false)}
          onPick={(outcome) => {
            setCallingResult(false);
            saveMatch({ ...match, outcome });
            toast.show(matchState({ ...match, outcome }).result ?? 'Result changed', 'success');
          }}
        />
        <MomSheet
          match={match}
          visible={pickingMom}
          onClose={() => setPickingMom(false)}
          onPick={(id) => {
            saveMatch({ ...match, mom: id });
            setPickingMom(false);
            toast.show(id ? `${playerName(match, id)} is Man of the Match` : 'Crease picks the Man of the Match', 'success');
          }}
        />
        <Sheet visible={deleting} onClose={() => setDeleting(false)} title="Delete this match?">
          <View style={{ gap: space.md }}>
            <Text style={styles.deleteText}>
              {match.teams[0].name} v {match.teams[1].name}, {new Date(match.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
              {state.result ? ` · ${state.result}` : ''}. Its runs and wickets leave everyone’s stats and the record book{user ? ', for everyone in the club' : ''}. This can’t be undone.
            </Text>
            <Button
              variant="danger"
              icon="trash-outline"
              label={user ? 'Delete it for everyone' : 'Delete the match'}
              onPress={() => {
                setDeleting(false);
                router.replace('/');
                deleteMatch(match.id);
              }}
            />
            <Button variant="ghost" label="Keep it" onPress={() => setDeleting(false)} />
          </View>
        </Sheet>
        {sharing && <ShareCardSheet match={match} all={matches} visible onClose={() => setSharing(false)} notify={toast.show} />}
        {toast.element}
    </>
  );

  // The page wears the app's own colours; team colours are for team and player pages.
  const tint = FIELD;
  const heroProps = {
    match,
    state,
    mom,
    canCall: canChangeResult(match, access),
    admin,
    onCall: () => setCallingResult(true),
    onPickMom: () => setPickingMom(true),
    wide,
  };
  const pageBody = (
    <Rise key={shown} index={0} step={0}>
      {body}
    </Rise>
  );

  // A tablet or laptop: the head with its tools, the result as a panel in the sides' colours, the tabs sticking.
  if (wide)
    return (
      <Screen>
        <View style={{ paddingHorizontal: layout.gutter, paddingTop: space.lg }}>
          <Page>
            <WideHead
              title={`${match.teams[0].name} v ${match.teams[1].name}`}
              sub={`Scorecard · ${new Date(match.createdAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · ${match.rules.overs} overs`}
              onBack={back}
              right={tools}
            />
          </Page>
        </View>
        <ScrollView
          ref={scrollRef}
          stickyHeaderIndices={[1]}
          scrollEventThrottle={32}
          onScroll={(e) => (scrolledTo.current = e.nativeEvent.contentOffset.y)}
          contentContainerStyle={{ paddingBottom: insets.bottom + space.xxl }}
        >
          <View style={{ paddingHorizontal: pad }}>
            <Page>
              <LinearGradient colors={tint} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroPanel}>
                <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.25)']} style={StyleSheet.absoluteFill} />
                <ResultHero {...heroProps} />
              </LinearGradient>
            </Page>
          </View>
          <View style={{ backgroundColor: colors.bg, paddingHorizontal: pad, paddingTop: space.lg, paddingBottom: space.sm }} onLayout={(e) => setWideTabY(e.nativeEvent.layout.y)}>
            <Page>
              <TabBar tabs={tabs} value={shown} onChange={pickTab} />
            </Page>
          </View>
          <View style={{ paddingHorizontal: pad }}>
            <Page>{pageBody}</Page>
          </View>
        </ScrollView>
        {sheets}
      </Screen>
    );

  // A phone: the result straight on the flood under the status bar, glass buttons on it; once scrolled, the glass bar.
  const barH = insets.top + 48;
  const title = `${shortSide(match.teams[0].name, match)} v ${shortSide(match.teams[1].name, match)}`;
  const top = (
    <View style={styles.topBar}>
      <FloodButton icon="chevron-back" label="Back" onPress={back} />
      <View style={{ flex: 1 }} />
      {admin && editMode && <FloodButton icon="checkmark" label="Done editing" onPress={() => setEditMode(false)} />}
      {state.result && <FloodButton icon="share-outline" label="Share result picture" onPress={() => setSharing(true)} />}
      <FloodButton icon="ellipsis-horizontal" label="Match options" onPress={() => setMenu(true)} />
    </View>
  );
  return (
    <Screen style={{ paddingTop: 0 }}>
      <Animated.ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.xxl }}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: Platform.OS !== 'web',
          listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
            const y = e.nativeEvent.contentOffset.y;
            scrolledTo.current = y;
            setScrolled(y > 120);
            setStuck(tabY > 0 && y > tabY - barH);
          },
        })}
      >
        <Flood motif="scorebook" tint={tint} height={edge.height} fade={edge.fade} />
        {/* The hero, measured, so the flood fades out just under it and the tabs start on the page. */}
        <FloodZone tint={tint} style={{ paddingHorizontal: space.lg, paddingTop: insets.top + space.sm }} onLayout={edge.onLayout}>
          <ResultHero {...heroProps} top={top} />
        </FloodZone>
        <View style={[styles.tabWrap, { marginTop: AFTER_FLOOD }]} onLayout={(e) => setTabY(e.nativeEvent.layout.y)}>
          <TabBar tabs={tabs} value={shown} onChange={pickTab} />
        </View>
        <View style={{ paddingHorizontal: space.lg }}>{pageBody}</View>
      </Animated.ScrollView>
      {stuck && (
        <View style={[styles.floatTabs, { top: barH }]}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Glass style={[StyleSheet.absoluteFill, styles.floatGlass]} intensity={60} />
          </View>
          <TabBar tabs={tabs} value={shown} onChange={pickTab} />
        </View>
      )}
      <ScrollEdgeBar
        y={scrollY}
        from={120}
        title={title}
        left={scrolled ? <EdgeButton icon="chevron-back" label="Back" onPress={back} /> : null}
        right={
          scrolled ? (
            <View style={styles.edgeRight}>
              {state.result && <EdgeButton icon="share-outline" label="Share result picture" onPress={() => setSharing(true)} />}
              <EdgeButton icon="ellipsis-horizontal" label="Match options" onPress={() => setMenu(true)} />
            </View>
          ) : null
        }
      />
      {sheets}
    </Screen>
  );
}

const styles = StyleSheet.create({
  options: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: colors.inset },
  optionsText: { color: colors.text, fontSize: 15, ...font.semibold },

  // The hero on the flood: white type, glass on the colours.
  hero: { gap: space.xl, paddingBottom: space.lg },
  heroPanel: { borderRadius: 28, overflow: 'hidden', padding: space.xxl, marginBottom: space.xs },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  floodButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: -space.sm },
  resultRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  resultWho: { flex: 1, color: '#FFFFFF', fontSize: 38, lineHeight: 42, letterSpacing: -0.9, ...font.heavy },
  resultHow: { color: 'rgba(255,255,255,0.8)', fontSize: 26, lineHeight: 31, letterSpacing: -0.5, ...font.bold },
  floodPill: { paddingHorizontal: space.md, height: 32, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.22)' },
  floodPillText: { color: '#FFFFFF', fontSize: 13, ...font.semibold },
  faceOff: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  side: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6 },
  crestDisc: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  winBadge: { position: 'absolute', right: -2, top: -2, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.gold },
  vsText: { color: 'rgba(255,255,255,0.55)', fontSize: 24, ...font.heavy, fontStyle: 'italic', letterSpacing: -1, marginTop: 30, width: 22, textAlign: 'center' },
  sideName: { color: '#FFFFFF', fontSize: 17, lineHeight: 21, ...font.bold, textAlign: 'center' },
  score: { color: '#FFFFFF', fontSize: 64, lineHeight: 68, letterSpacing: -2.6, ...font.heavy, ...type.num },
  scoreWk: { color: 'rgba(255,255,255,0.6)', fontSize: 28, letterSpacing: -0.8, ...font.heavy, ...type.num },
  sideOvers: { color: 'rgba(255,255,255,0.8)', fontSize: 13, ...font.medium, ...type.num, marginTop: -4 },
  heroNote: { color: 'rgba(255,255,255,0.75)', fontSize: 13, lineHeight: 18, ...font.medium },
  momChip: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: 26, paddingVertical: space.sm + 2, paddingLeft: space.sm + 2, paddingRight: space.md },
  momMain: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  momStar: { position: 'absolute', right: -3, bottom: -3, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  momLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 12, ...font.semibold },
  momName: { color: '#FFFFFF', fontSize: 17, lineHeight: 22, ...font.bold },
  momSum: { color: 'rgba(255,255,255,0.8)', fontSize: 13, ...font.regular },

  // The scroll edge: small round buttons on the bar, the tabs settling under it.
  edgeButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.inset },
  edgeRight: { flexDirection: 'row', gap: 4 },
  floatTabs: { position: 'absolute', left: 0, right: 0, zIndex: 49, paddingHorizontal: space.lg, paddingVertical: space.sm },
  floatGlass: { borderRadius: 0, borderWidth: 0, borderBottomWidth: StyleSheet.hairlineWidth },
  tabWrap: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.sm },

  // Tabs: one pill bar, the picked tab filled.
  // The bar scrolls to the screen's edges, its ends lined up with the page.
  tabsBleed: { marginHorizontal: -space.lg, flexGrow: 0 },
  tabsScroll: { flexGrow: 1, paddingHorizontal: space.lg },
  tabs: { flexDirection: 'row', backgroundColor: colors.inset, borderRadius: radius.pill, padding: 3, gap: 2, flexGrow: 1 },
  tab: { minHeight: 38, paddingHorizontal: 14, justifyContent: 'center', borderRadius: radius.pill },
  tabOn: { backgroundColor: colors.text },
  tabText: { color: colors.muted, fontSize: 15, ...font.semibold },
  tabTextOn: { color: colors.bg, ...font.bold },
  tabSub: { color: colors.faint, fontSize: 11, ...font.semibold, ...type.num },

  // Menu.
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: 56, borderRadius: radius.lg, backgroundColor: colors.surfaceHi },
  menuIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentDim },
  menuTitle: { color: colors.text, fontSize: 17, ...font.semibold },
  menuSub: { color: colors.muted, fontSize: 13, ...font.regular },

  // Summary: the stars as bento tiles, moments as small tiles that slide, the innings drawn stand by stand.
  bentoRow: { flexDirection: 'row', gap: space.sm },
  starTile: { backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: 2, overflow: 'hidden' },
  starTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: space.sm },
  starCrest: { position: 'absolute', right: -6, bottom: -4 },
  starName: { color: colors.text, fontSize: 15, ...font.semibold },
  starBig: { color: colors.text, ...font.heavy, fontSize: 34, lineHeight: 40, letterSpacing: -1.3, ...type.num },
  starSmall: { color: colors.faint, ...font.semibold, fontSize: 13, letterSpacing: 0 },
  starFoot: { color: colors.faint, fontSize: 12, ...font.medium, ...type.num },
  storyBleed: { marginHorizontal: -space.lg, flexGrow: 0 },
  storyRow: { gap: space.sm, paddingHorizontal: space.lg },
  storyTile: { width: 150, minHeight: 104, backgroundColor: colors.surface, borderRadius: 20, padding: space.md, gap: space.sm },
  storyIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.goldDim, alignItems: 'center', justifyContent: 'center' },
  storyText: { color: colors.text, fontSize: 14, lineHeight: 18, ...font.semibold },
  standsCard: { borderRadius: 24, gap: space.lg },
  standsHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  standsTeam: { flex: 1, color: colors.text, fontSize: 15, ...font.semibold },
  standsTotal: { color: colors.text, fontSize: 17, ...font.heavy, ...type.num },
  standsTrack: { height: 26, borderRadius: 8, backgroundColor: colors.inset, overflow: 'hidden' },
  standsBar: { flexDirection: 'row', height: 26, gap: 2 },
  standSeg: { minWidth: 4, alignItems: 'center', justifyContent: 'center' },
  standText: { color: colors.bg, fontSize: 11, ...font.bold, ...type.num },

  // Innings: the total, then calm grouped tables: runs and figures big, the rest small and grey.
  totalRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md, marginBottom: space.lg, paddingHorizontal: space.xs },
  totalTeam: { color: colors.text, fontSize: 22, lineHeight: 26, letterSpacing: -0.4, ...font.heavy },
  totalSub: { color: colors.muted, fontSize: 13, ...font.medium, marginTop: 2, ...type.num },
  total: { color: colors.text, fontSize: 48, lineHeight: 52, letterSpacing: -2, ...font.heavy, ...type.num },
  totalWk: { color: colors.faint, fontSize: 24, letterSpacing: -0.4, ...font.heavy, ...type.num },
  table: { padding: 0, overflow: 'hidden', borderRadius: 24 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: 6 },
  th: { fontSize: 12, ...font.semibold, color: colors.faint, width: 26, textAlign: 'right' },
  /** The strike rate and economy column: room for 234.6, and no more, so a name fits on a phone. */
  wide: { width: 42 },
  colRuns: { width: 40, alignItems: 'flex-end' },
  colFig: { width: 54, textAlign: 'right' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minWidth: 0 },
  /** Under the name, lined up with it past the photo. */
  howIndent: { marginLeft: 32 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingVertical: 10, minHeight: 56 },
  /** A hairline under the text, inset past the photo, as in a grouped list. */
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: space.lg + 32 },
  sepFull: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: space.lg, marginTop: 2 },
  footRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingVertical: 8 },
  footLabel: { color: colors.muted, fontSize: 15, ...font.semibold, width: 56 },
  footNum: { color: colors.text, fontSize: 15, ...font.bold, ...type.num },
  totalNum: { color: colors.text, fontSize: 22, letterSpacing: -0.5, ...font.heavy, ...type.num },
  name: { color: colors.text, fontSize: 15, lineHeight: 19, ...font.semibold },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, minWidth: 0 },
  how: { color: colors.faint, fontSize: 12, lineHeight: 16, ...font.regular, marginTop: 2, flexShrink: 1 },
  runs: { color: colors.text, fontSize: 21, lineHeight: 24, letterSpacing: -0.5, ...font.heavy, ...type.num },
  runsStar: { color: colors.faint, fontSize: 15, ...font.bold },
  fig: { color: colors.faint, fontSize: 21, lineHeight: 24, letterSpacing: -0.5, ...font.heavy, ...type.num },
  figRuns: { color: colors.muted, fontSize: 15, letterSpacing: 0, ...font.semibold },
  td: { width: 26, textAlign: 'right', color: colors.muted, fontSize: 14, ...font.medium, ...type.num },
  srText: { color: colors.faint, fontSize: 13 },
  editHint: {
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'flex-start',
    backgroundColor: colors.accentDim,
    borderRadius: radius.xl,
    padding: space.lg,
    marginBottom: space.md,
  },
  editHintText: { flex: 1, color: colors.text, fontSize: 13, lineHeight: 19, ...font.medium },
  namesHint: { color: colors.muted, fontSize: 13, lineHeight: 19, ...font.regular },
  namesTeam: { fontSize: 15, ...font.semibold, color: colors.muted },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44, paddingVertical: 4 },
  playerRowName: { flex: 1, minWidth: 0, fontSize: 15, ...font.semibold, color: colors.text },
  addIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentDim },
  playerRowNote: { fontSize: 12, ...font.medium, color: colors.faint },
  editOver: { paddingHorizontal: space.lg, paddingVertical: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, gap: space.sm },
  editOverHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  editOverTitle: { flex: 1, fontSize: 13, ...font.semibold, color: colors.muted },
  editBalls: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  offNote: { color: colors.danger, fontSize: 12, ...font.semibold },
  deleteText: { color: colors.muted, fontSize: 15, lineHeight: 21, ...font.regular },
  empty: { color: colors.muted, textAlign: 'center', marginTop: space.xxl },
  momPick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surfaceHi,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: radius.lg,
    padding: space.md,
  },
  momPickOn: { borderColor: colors.accentInk },
  momPickName: { ...font.semibold, fontSize: 17, color: colors.text },
  momHint: { color: colors.muted, fontSize: 13, ...font.regular, lineHeight: 18 },
  momLine: { color: colors.muted, fontSize: 13, ...font.regular },
});
