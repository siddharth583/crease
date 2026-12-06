import { Icon } from './Icon.tsx';
import { StyleSheet, Text, View } from 'react-native';
import { matchState, oversText } from '../engine/engine.ts';
import { playerOfTheMatch, type SeriesState } from '../engine/stats.ts';
import type { Match } from '../engine/types.ts';
import { colors, font, hero, ownTeamTheme, radius, space, type } from '../theme.ts';
import { PlayerAvatar } from './Avatar.tsx';
import { Pulse, PopIn } from './motion.tsx';
import { TeamCrest } from './TeamCrest.tsx';
import { IconButton, PressableScale } from './ui.tsx';

// Pieces shared by the Home and Series screens: the match ticket, the series track and the trophy race.

/**
 * The colour a side is drawn in: its own theme, else one of the two data colours (cyan, purple). Never the app's green,
 * which is kept for what you can tap.
 */
export const sideInk = (name: string, index: 0 | 1, _onHero?: boolean) => ownTeamTheme(name)?.accent ?? (index === 0 ? colors.cyan : colors.violet);

/** A side's colour as text: its theme's readable ink, else the label colour. */
export const sideText = (name: string) => ownTeamTheme(name)?.ink ?? colors.text;

const shortDate = (t: number) => {
  const d = new Date(t);
  return `${d.getDate()} ${d.toLocaleDateString(undefined, { month: 'short' })}`;
};

/** "Copan Royals won by 6 runs" → ["Copan Royals", "won by 6 runs"], so the result reads in two tones. */
export function splitResult(result: string, names: string[]): [string, string] {
  const who = names.find((n) => result.startsWith(n));
  return who ? [who, result.slice(who.length).trim()] : [result, ''];
}

/** A side's name short enough for a result line: "Copan Strikers" v "Copan Royals" is Strikers v Royals. */
export function shortSide(name: string, all: string[]) {
  const words = all.map((n) => n.trim().split(/\s+/));
  const shared = words.length === 2 && words.every((w) => w.length > 1) && words[0][0].toLowerCase() === words[1][0].toLowerCase();
  return shared ? name.trim().split(/\s+/).slice(1).join(' ') : name.trim();
}

/** "Siddharth Singh" → "S. Singh": short enough for a chip. */
const initialled = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0][0]}. ${parts[parts.length - 1]}` : name;
};

/**
 * A finished (or running) match as a compact ticket: a line of facts, both sides with their crests and their scores
 * big, the winner in its own colour, then the result in two tones and the Man of the Match as a chip. `label` replaces
 * the facts line; `onMore` adds the ... button.
 */
export function MatchTicket({
  match,
  onPress,
  onLongPress,
  onMore,
  fill,
  label,
  accessibilityLabel,
}: {
  match: Match;
  onPress: () => void;
  onLongPress?: () => void;
  onMore?: () => void;
  fill?: boolean;
  label?: string;
  accessibilityLabel?: string;
}) {
  const state = matchState(match);
  const mom = state.result ? playerOfTheMatch(match) : null;
  const sides = state.innings.slice(0, 2);
  const winnerName = state.winner ? match.teams.find((t) => t.id === state.winner)?.name : undefined;
  const [who, how] = state.result ? splitResult(state.result, match.teams.map((t) => t.name)) : ['In progress', ''];
  const spoken =
    accessibilityLabel ??
    `${sides.map((inn) => `${inn.battingTeam.name} ${inn.runs} for ${inn.wickets}`).join(', ')}. ${state.result ?? 'In progress'}${mom ? `. Man of the Match ${mom.name}` : ''}`;
  const facts = label ?? `${shortDate(match.createdAt)} · ${match.rules.overs} overs`;
  return (
    <View style={[styles.wrap, fill && { flex: 1 }]}>
      <PressableScale
        scaleTo={0.98}
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityLabel={spoken}
        wrapStyle={fill ? { flex: 1 } : undefined}
        style={[styles.ticket, fill && { flex: 1 }]}
      >
        <View style={styles.top}>
          <Text style={styles.facts} numberOfLines={1}>
            {facts}
          </Text>
          {!label && match.series && (
            <View style={styles.seriesTag}>
              <Icon name="trophy" size={11} color={colors.gold} />
              <Text style={styles.seriesTagText} numberOfLines={1}>
                {match.series.name} {match.series.number}
              </Text>
            </View>
          )}
          {!state.result && (
            <View style={styles.liveTag}>
              <Pulse color={colors.danger} size={6} />
              <Text style={styles.liveTagText}>Live</Text>
            </View>
          )}
        </View>
        <View style={styles.sides}>
          {sides.map((inn, i) => {
            const won = state.winner === inn.battingTeam.id;
            const lost = Boolean(state.winner) && !won;
            const started = match.innings[i].events.length > 0;
            return (
              <View key={i} style={styles.line}>
                <View style={[styles.mark, won && { backgroundColor: sideInk(inn.battingTeam.name, i as 0 | 1) }]} />
                <TeamCrest name={inn.battingTeam.name} size={30} />
                <Text numberOfLines={1} style={[styles.team, lost && { color: colors.muted, ...font.medium }]}>
                  {inn.battingTeam.name}
                </Text>
                {started ? (
                  <>
                    <Text style={[styles.score, lost && { color: colors.muted }]}>
                      {inn.runs}
                      <Text style={styles.wkts}>/{inn.wickets}</Text>
                    </Text>
                    <Text style={styles.overs}>{oversText(inn.legalBalls)}</Text>
                  </>
                ) : (
                  <Text style={styles.yet}>Yet to bat</Text>
                )}
              </View>
            );
          })}
        </View>
        <View style={[styles.foot, onMore && { paddingRight: 40 }]}>
          <Text numberOfLines={1} style={styles.resultWho}>
            <Text style={winnerName ? { color: sideText(winnerName) } : null}>{winnerName && who === winnerName ? shortSide(who, match.teams.map((t) => t.name)) : who}</Text>
            {how ? <Text style={styles.resultHow}> {how}</Text> : null}
          </Text>
          {mom && (
            <View style={styles.mom}>
              <PlayerAvatar name={mom.name} size={18} />
              <Icon name="star" size={10} color={colors.gold} />
              <Text numberOfLines={1} style={styles.momName}>
                {initialled(mom.name)}
              </Text>
            </View>
          )}
        </View>
      </PressableScale>
      {onMore && (
        <View style={styles.more}>
          <IconButton icon="ellipsis-horizontal" label="More for this match" onPress={onMore} />
        </View>
      )}
    </View>
  );
}

/**
 * A capsule for each match of a series, filled in the colour of the side that won it, empty for those still to play.
 * Reads the story of the series at a glance. Ended early: only the matches played.
 */
export function SeriesTrack({ series, height = 8 }: { series: SeriesState; height?: number }) {
  const numbers = series.ended ? series.matches.map((x) => x.series!.number) : Array.from({ length: series.slots }, (_, i) => i + 1);
  return (
    <View style={styles.track}>
      {numbers.map((no) => {
        const m = series.matches.find((x) => x.series!.number === no);
        const st = m ? matchState(m) : null;
        const winner = st?.result ? m!.teams.find((t) => t.id === st.winner)?.name ?? 'tie' : null;
        const idx = winner && winner !== 'tie' ? (winner.trim().toLowerCase() === series.teams[0].trim().toLowerCase() ? 0 : 1) : 0;
        return (
          <PopIn key={no} style={{ flex: 1 }}>
            <View
              accessibilityLabel={`Match ${no}: ${winner === null ? (m ? 'in progress' : 'to play') : winner === 'tie' ? 'tied' : `${winner} won`}`}
              style={[
                { height, borderRadius: height / 2 },
                winner === null
                  ? m
                    ? { borderWidth: 1.5, borderColor: colors.danger }
                    : { backgroundColor: colors.inset }
                  : winner === 'tie'
                    ? { backgroundColor: colors.faint }
                    : { backgroundColor: sideInk(winner, idx as 0 | 1) },
              ]}
            />
          </PopIn>
        );
      })}
    </View>
  );
}

/**
 * The race to the trophy: a row per side, its crest, its name and a capsule per win it needs, filled in its colour as it
 * wins. Reads at a glance who is ahead and how far each is from taking the series.
 */
export function TrophyRace({ series, onHero }: { series: SeriesState; onHero?: boolean }) {
  // The wins set out for (3 of a best of 5), or more once a side has gone past them. Ended: the boxes run to the
  // winner's tally, so the side that took it shows a full row.
  const need = series.ended ? Math.max(1, ...series.wins) : Math.max(Math.floor(series.of / 2) + 1, ...series.wins);
  const textColor = onHero ? hero.text : colors.text;
  const dim = onHero ? hero.muted : colors.muted;
  return (
    <View style={{ gap: space.md }}>
      {series.teams.map((name, i) => {
        const wins = series.wins[i];
        const ink = sideInk(name, i as 0 | 1, onHero);
        const leading = series.played > 0 && wins > series.wins[1 - i];
        return (
          <View key={i} style={styles.raceRow} accessibilityLabel={`${name}: ${wins} of ${need} wins needed`}>
            <TeamCrest name={name} size={26} />
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <Text numberOfLines={1} style={[styles.raceName, { color: leading ? textColor : dim }]}>
                {name}
              </Text>
              <View style={styles.raceBar}>
                {Array.from({ length: need }, (_, k) => (
                  <PopIn key={k} style={{ flex: 1 }}>
                    <View style={[styles.raceCell, k < wins ? { backgroundColor: ink } : { backgroundColor: onHero ? hero.ink(0.12) : colors.inset }]} />
                  </PopIn>
                ))}
              </View>
            </View>
            <Text style={[styles.raceCount, { color: leading ? textColor : dim }]}>
              {wins}
              <Text style={{ color: onHero ? hero.faint : colors.faint, fontSize: 13 }}>/{need}</Text>
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * The series page's race, drawn as one: the two sides at either end, their wins filling in towards the trophy in the
 * middle (first to it takes the series), then the matches as a timeline, each one played wearing the winner's crest.
 */
export function SeriesRace({ series }: { series: SeriesState }) {
  const need = series.ended ? Math.max(1, ...series.wins) : Math.max(Math.floor(series.of / 2) + 1, ...series.wins);
  const numbers = series.ended ? series.matches.map((x) => x.series!.number) : Array.from({ length: series.slots }, (_, i) => i + 1);
  const ink = (i: 0 | 1) => sideInk(series.teams[i], i);
  const lead = series.wins[0] === series.wins[1] ? null : series.wins[0] > series.wins[1] ? 0 : 1;
  // The leader on the left, as on the hero above.
  const [L, R]: [0 | 1, 0 | 1] = lead === 1 ? [1, 0] : [0, 1];
  const half = (i: 0 | 1, right: boolean) => (
    <View style={[styles.rcHalf, right && { flexDirection: 'row-reverse' }]}>
      {Array.from({ length: need }, (_, k) => (
        <PopIn key={k} style={{ flex: 1 }}>
          <View style={[styles.rcCell, k < series.wins[i] ? { backgroundColor: ink(i) } : null]} />
        </PopIn>
      ))}
    </View>
  );
  const side = (i: 0 | 1, right: boolean) => (
    <View style={[styles.rcSide, right && { alignItems: 'flex-end' }]} accessibilityLabel={`${series.teams[i]}: ${series.wins[i]} of ${need} wins`}>
      <View style={[styles.rcTop, right && { flexDirection: 'row-reverse' }]}>
        <TeamCrest name={series.teams[i]} size={40} />
        <Text style={[styles.rcWins, { color: lead === null || lead === i ? ink(i) : colors.faint }]}>{series.wins[i]}</Text>
      </View>
      <Text numberOfLines={1} style={[styles.rcName, right && { textAlign: 'right' }]}>
        {series.teams[i]}
      </Text>
    </View>
  );
  return (
    <View style={{ gap: space.lg }}>
      <View style={styles.rcHead}>
        {side(L, false)}
        <View style={styles.rcMid}>
          <View style={styles.rcCup}>
            <Icon name="trophy" size={20} color={colors.gold} />
          </View>
          <Text style={styles.rcFirst}>{series.ended ? 'Final' : `First to ${need}`}</Text>
        </View>
        {side(R, true)}
      </View>
      <View style={styles.rcTrack}>
        {half(L, false)}
        <View style={styles.rcGoal} />
        {half(R, true)}
      </View>
      <View style={styles.rcRule} />
      {/* The matches as a timeline: a line through them, each played one in the winner's ring with their crest. */}
      <View style={styles.rcLine}>
        <View style={styles.rcThread} />
        {numbers.map((no) => {
          const m = series.matches.find((x) => x.series!.number === no);
          const st = m ? matchState(m) : null;
          const winner = st?.result ? m!.teams.find((t) => t.id === st.winner)?.name ?? 'tie' : null;
          const idx = winner && winner !== 'tie' ? (winner.trim().toLowerCase() === series.teams[0].trim().toLowerCase() ? 0 : 1) : 0;
          const live = Boolean(m) && winner === null;
          return (
            <View key={no} style={styles.rcStop} accessibilityLabel={`Match ${no}: ${winner === null ? (live ? 'being played' : 'to play') : winner === 'tie' ? 'tied' : `${winner} won`}`}>
              <PopIn>
                {winner && winner !== 'tie' ? (
                  <View style={[styles.rcDisc, { borderColor: ink(idx as 0 | 1), backgroundColor: colors.surface }]}>
                    <TeamCrest name={winner} size={24} />
                  </View>
                ) : (
                  <View style={[styles.rcDisc, winner === 'tie' ? { backgroundColor: colors.inset, borderColor: colors.inset } : live ? { borderColor: colors.danger } : styles.rcDiscTodo]}>
                    <Text style={[styles.rcDiscNo, live && { color: colors.danger }]}>{winner === 'tie' ? '=' : no}</Text>
                  </View>
                )}
              </PopIn>
              <Text style={styles.rcStopNo}>{live ? 'Live' : `M${no}`}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rcHead: { flexDirection: 'row', alignItems: 'flex-start' },
  rcSide: { flex: 1, minWidth: 0, gap: 6 },
  rcTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rcWins: { fontSize: 44, lineHeight: 48, letterSpacing: -1.6, ...font.heavy, ...type.num },
  rcName: { color: colors.text, fontSize: 15, ...font.semibold },
  rcMid: { alignItems: 'center', gap: 6, paddingHorizontal: space.sm, paddingTop: 2 },
  rcCup: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.goldDim },
  rcFirst: { color: colors.muted, fontSize: 12, ...font.semibold },
  rcTrack: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rcHalf: { flex: 1, flexDirection: 'row', gap: 4 },
  rcCell: { height: 10, borderRadius: 5, backgroundColor: 'rgba(120,120,128,0.16)' },
  rcGoal: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.gold },
  rcRule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  rcLine: { flexDirection: 'row', justifyContent: 'space-between' },
  rcThread: { position: 'absolute', left: 20, right: 20, top: 19, height: 2, borderRadius: 1, backgroundColor: 'rgba(120,120,128,0.18)' },
  rcStop: { alignItems: 'center', gap: 6, width: 40 },
  rcDisc: { width: 40, height: 40, borderRadius: 20, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  rcDiscTodo: { borderColor: 'rgba(120,120,128,0.3)', borderStyle: 'dashed' },
  rcDiscNo: { color: colors.faint, fontSize: 15, ...font.bold, ...type.num },
  rcStopNo: { color: colors.faint, fontSize: 11, ...font.semibold },
  wrap: { justifyContent: 'center' },
  ticket: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    paddingHorizontal: space.lg,
    paddingTop: 14,
    paddingBottom: 12,
    gap: 10,
    overflow: 'hidden',
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  facts: { flexShrink: 1, color: colors.faint, fontSize: 12, ...font.semibold, ...type.num },
  seriesTag: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  seriesTagText: { color: colors.gold, fontSize: 12, ...font.semibold },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 20, paddingHorizontal: 8, borderRadius: radius.pill, backgroundColor: colors.dangerDim, marginLeft: 'auto' },
  liveTagText: { color: colors.danger, fontSize: 11, ...font.bold },
  sides: { gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  /** The winner's mark: a short bar in its colour at the edge of the card. */
  mark: { position: 'absolute', left: -space.lg, top: 6, bottom: 6, width: 4, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  team: { flex: 1, minWidth: 0, color: colors.text, fontSize: 16, ...font.bold },
  score: { color: colors.text, fontSize: 28, lineHeight: 32, letterSpacing: -0.9, ...font.heavy, ...type.num },
  wkts: { fontSize: 16, letterSpacing: 0, ...font.bold, color: colors.faint },
  overs: { width: 32, textAlign: 'right', color: colors.faint, fontSize: 12, ...font.medium, ...type.num },
  yet: { color: colors.faint, fontSize: 13, ...font.medium },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 28, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  resultWho: { flex: 1, minWidth: 0, color: colors.text, fontSize: 14, ...font.bold },
  resultHow: { color: colors.muted, ...font.medium },
  mom: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '42%', height: 26, paddingLeft: 4, paddingRight: 10, borderRadius: radius.pill, backgroundColor: colors.goldDim },
  momName: { flexShrink: 1, color: colors.text, fontSize: 12, ...font.semibold },
  more: { position: 'absolute', right: 6, bottom: 2 },
  track: { flexDirection: 'row', gap: 4 },
  raceRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  raceName: { fontSize: 15, ...font.semibold },
  raceBar: { flexDirection: 'row', gap: 4 },
  raceCell: { height: 8, borderRadius: 4 },
  raceCount: { minWidth: 34, textAlign: 'right', ...font.heavy, fontSize: 20, letterSpacing: -0.4, ...type.num },
});
