import { Icon } from './Icon.tsx';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Platform, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { oversText, playerName, type BallView, type InningsState } from '../engine/engine.ts';
import { plural } from '../engine/text.ts';
import { chaseChance, situationOf } from '../engine/winProb.ts';
import type { Match } from '../engine/types.ts';
import { colors, font, radius, space, type, FIELD } from '../theme.ts';
import { Glass } from './Glass.tsx';
import { PlayerAvatar } from './Avatar.tsx';
import { PlayerPhoto } from './MomAward.tsx';
import { photoFor } from '../engine/photos.ts';
import { usePhotos } from '../store/sync.tsx';
import { EASE_OUT, GrowBar, Pulse, Ticker, useReducedMotion } from './motion.tsx';
import { TeamCrest } from './TeamCrest.tsx';
import { BallChip as BallChipLazy, IconButton, MetaPill, PressableScale, StatRow } from './ui.tsx';

// The live screen's scoreboard, the batters and bowler, and the over strips. Presentation only.

const native = Platform.OS !== 'web';
export const rate = (runs: number, balls: number) => (balls ? ((runs * 6) / balls).toFixed(2) : '0.00');

/** The two colours an innings is played in: the batting side's first, then the bowlers'. */
/** The live card's colours: the app's own, whoever is playing (team colours belong to team and player pages). */
export const liveTint = (_batting: string, _bowling: string): [string, string] => FIELD;

/** A "+4" that lifts off the score and fades whenever the total goes up. */
function RunDelta({ runs }: { runs: number }) {
  const still = useReducedMotion();
  const prev = useRef(runs);
  const v = useRef(new Animated.Value(1)).current;
  const delta = useRef(0);
  useEffect(() => {
    const d = runs - prev.current;
    prev.current = runs;
    if (d <= 0 || still) return;
    delta.current = d;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 1100, easing: EASE_OUT, useNativeDriver: native }).start();
  }, [runs, still, v]);
  return (
    <Animated.Text
      pointerEvents="none"
      style={[
        s.delta,
        {
          opacity: v.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, -22] }) }],
        },
      ]}
    >
      {delta.current > 0 ? `+${delta.current}` : ''}
    </Animated.Text>
  );
}

/** Off a flood (a tablet's column), the scoreboard brings its own: a rounded panel in the two sides' colours. */
function Shell({ bare, tint, big, children }: { bare?: boolean; tint: [string, string]; big?: boolean; children: ReactNode }) {
  if (bare) return <View style={s.bare}>{children}</View>;
  return (
    <LinearGradient colors={tint} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.shell, big && { padding: space.xl }]}>
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.25)']} style={StyleSheet.absoluteFill} />
      {children}
    </LinearGradient>
  );
}

/**
 * The scoreboard, white on the batting side's colours: the side, the score huge on rolling digits with the wickets
 * dimmer beside it, how far through the innings we are, and the overs, run rate and target on a pane of glass. For a
 * chase, what it takes, the win chance and a one-line takeaway. `bare`: it sits straight on the page's flood.
 * `big`: a tablet or laptop.
 */
export function Scoreboard({
  match,
  s: inn,
  index,
  big,
  bare,
  compact,
}: {
  match: Match;
  s: InningsState;
  index: number;
  big?: boolean;
  bare?: boolean;
  /** The scorer's phone: one giant score and the one line that matters, so the batters and the pad fit under it. */
  compact?: boolean;
}) {
  const ballsLeft = inn.maxBalls - inn.legalBalls;
  const chasing = inn.target !== null && inn.status !== 'done';
  const need = chasing ? Math.max(inn.target! - inn.runs, 0) : null;
  const projected = inn.legalBalls >= 6 ? Math.round(inn.runs + (inn.runs / inn.legalBalls) * ballsLeft) : null;
  const progress = Math.min(1, inn.legalBalls / inn.maxBalls);
  const sit = chasing ? situationOf(match, inn) : null;
  const chance = sit ? chaseChance(sit) : null;
  const crr = inn.legalBalls ? (inn.runs * 6) / inn.legalBalls : 0;
  const rrr = need !== null && ballsLeft > 0 ? (need * 6) / ballsLeft : null;
  const size = big ? 112 : 96;
  const line = Math.round(size * 1.06);
  const label = index >= 2 ? 'Super over' : index === 0 ? '1st innings' : '2nd innings';
  const extras = inn.extras.wide + inn.extras.noball + inn.extras.bye + inn.extras.legbye + inn.extras.penalty;
  // One line to take away: what the chase asks against what the side is doing, or where the innings is heading.
  const takeaway =
    need !== null
      ? need === 0
        ? 'Scores level: one more wins it'
        : rrr === null
          ? ''
          : rrr > crr + 0.05
            ? `Needs ${rrr.toFixed(1)} an over, scoring ${crr.toFixed(1)}`
            : `Ahead of the rate: needs ${rrr.toFixed(1)} an over, scoring ${crr.toFixed(1)}`
      : projected !== null
        ? `On course for ${projected} at ${crr.toFixed(1)} an over`
        : '';
  const stand = inn.partnership.balls > 0 || inn.partnership.runs > 0 ? `Stand ${inn.partnership.runs} (${inn.partnership.balls})` : '';

  if (compact) {
    const sz = 84;
    const ln = 88;
    // The quiet line keeps its height whatever it says, so nothing under it moves from ball to ball.
    const quiet = [
      chasing ? `Target ${inn.target}` : projected !== null ? `Projected ${projected}` : null,
      `Extras ${extras}`,
      stand || null,
    ]
      .filter(Boolean)
      .join('  ·  ');
    return (
      <View style={s.compact}>
        <View style={s.cTop}>
          <TeamCrest name={inn.battingTeam.name} size={24} />
          <Text numberOfLines={1} style={s.cTeam}>
            {inn.battingTeam.name}
            <Text style={s.cVs}>  v {inn.bowlingTeam.name}</Text>
          </Text>
        </View>
        <View style={s.cScoreRow}>
          <View style={s.cScore} accessibilityLabel={`${inn.runs} for ${inn.wickets}`}>
            <View>
              <Ticker value={inn.runs} lineHeight={ln} style={[s.score, { fontSize: sz, lineHeight: ln, letterSpacing: -sz * 0.045 }]} />
              <RunDelta runs={inn.runs} />
            </View>
            <Text style={[s.wickets, s.cSlash]}>/</Text>
            <Ticker value={inn.wickets} lineHeight={48} style={[s.wickets, s.cWickets]} />
          </View>
          <View style={s.cOvers} accessibilityLabel={`${oversText(inn.legalBalls)} of ${match.rules.overs} overs, run rate ${crr.toFixed(2)}`}>
            <Text style={s.cOversNum}>
              {oversText(inn.legalBalls)}
              <Text style={s.cOversOf}> / {match.rules.overs}</Text>
            </Text>
            <Text style={s.cRate}>RR {crr.toFixed(2)}</Text>
          </View>
        </View>
        <View style={s.progress} accessibilityLabel={`${oversText(inn.legalBalls)} of ${match.rules.overs} overs`}>
          <GrowBar share={progress} trackStyle={StyleSheet.absoluteFill} style={s.progressFill} />
          {match.rules.overs <= 25 &&
            Array.from({ length: match.rules.overs - 1 }, (_, i) => <View key={i} style={[s.notch, { left: `${((i + 1) / match.rules.overs) * 100}%` }]} />)}
        </View>
        {need !== null && (
          // The chase in one bold line: what it takes, and what it asks an over.
          <View style={s.cChase} accessibilityLabel={`Need ${need} off ${ballsLeft} balls${chance !== null ? `, win chance ${Math.round(chance * 100)} percent` : ''}`}>
            <Text numberOfLines={1} style={s.cNeed}>
              {need === 0 ? 'Scores level' : `Need ${need}`}
              {need > 0 && <Text style={s.cOff}> off {ballsLeft}</Text>}
            </Text>
            <Text style={s.cAsk}>
              {rrr !== null && need > 0 ? `RRR ${rrr.toFixed(2)}` : ''}
              {chance !== null ? `${rrr !== null && need > 0 ? '  ·  ' : ''}${Math.round(chance * 100)}% win` : ''}
            </Text>
          </View>
        )}
        <Text numberOfLines={1} style={s.cQuiet}>
          {quiet}
        </Text>
      </View>
    );
  }

  return (
    <Shell bare={bare} big={big} tint={liveTint(inn.battingTeam.name, inn.bowlingTeam.name)}>
      <View style={s.top}>
        <View style={s.crestDisc}>
          <TeamCrest name={inn.battingTeam.name} size={big ? 40 : 34} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[s.team, big && { fontSize: 24 }]}>
            {inn.battingTeam.name}
          </Text>
          <Text numberOfLines={1} style={s.against}>
            batting against {inn.bowlingTeam.name}
          </Text>
        </View>
        {!bare && (
          <View style={s.livePill}>
            <Pulse color="#FFFFFF" size={6} />
            <Text style={s.liveText}>{label}</Text>
          </View>
        )}
      </View>

      <View style={s.scoreRow} accessibilityLabel={`${inn.runs} for ${inn.wickets}`}>
        <View>
          <Ticker value={inn.runs} lineHeight={line} style={[s.score, { fontSize: size, lineHeight: line, letterSpacing: -size * 0.045 }]} />
          <RunDelta runs={inn.runs} />
        </View>
        <Text style={[s.wickets, { fontSize: size * 0.46, lineHeight: size * 0.46 + 4, marginBottom: size * 0.1 }]}>/</Text>
        <Ticker
          value={inn.wickets}
          lineHeight={Math.round(size * 0.52)}
          style={[s.wickets, { fontSize: size * 0.46, lineHeight: Math.round(size * 0.52) }]}
        />
        <View style={{ flex: 1 }} />
        {chasing && (
          <View style={s.targetBox}>
            <Text style={s.targetLabel}>Target</Text>
            <Text style={s.targetValue}>{inn.target}</Text>
          </View>
        )}
      </View>

      {/* One notch per over, filling as the innings goes. */}
      <View style={s.progress} accessibilityLabel={`${oversText(inn.legalBalls)} of ${match.rules.overs} overs`}>
        <GrowBar share={progress} trackStyle={StyleSheet.absoluteFill} style={s.progressFill} />
        {match.rules.overs <= 25 &&
          Array.from({ length: match.rules.overs - 1 }, (_, i) => <View key={i} style={[s.notch, { left: `${((i + 1) / match.rules.overs) * 100}%` }]} />)}
      </View>

      <Glass tone="onColor" style={s.panel}>
        <StatRow
          onTint
          size={big ? 28 : 24}
          items={[
            { value: oversText(inn.legalBalls), unit: ` / ${match.rules.overs}`, label: 'Overs' },
            { value: crr.toFixed(2), label: 'Run rate' },
            need !== null
              ? { value: String(need), unit: ` off ${ballsLeft}`, label: 'To win' }
              : { value: projected === null ? '–' : String(projected), label: 'Projected' },
          ]}
        />
        {chance !== null && (
          <View style={s.chanceRow} accessibilityLabel={`Win chance ${Math.round(chance * 100)} percent`}>
            <Text style={s.chanceLabel}>Win chance {Math.round(chance * 100)}%</Text>
            <View style={s.chanceTrack}>
              <GrowBar share={chance} trackStyle={StyleSheet.absoluteFill} style={s.chanceFill} />
            </View>
          </View>
        )}
      </Glass>

      <View style={s.foot}>
        {takeaway ? (
          <Text style={s.takeaway} numberOfLines={2}>
            {takeaway}
          </Text>
        ) : null}
        <View style={s.footPills}>
          <MetaPill onTint label={`Extras ${extras}`} />
          {stand ? <MetaPill onTint label={stand} /> : null}
        </View>
      </View>
    </Shell>
  );
}

// ─── Crease ──────────────────────────────────────────────────────────────────

/** The batters and bowler. Without `onSwap` and `onRetire` it's to watch only. `big`: larger photos on a tablet or laptop. */
export function Crease({
  match,
  s: inn,
  onSwap,
  onRetire,
  big,
  compact,
}: {
  match: Match;
  s: InningsState;
  onSwap?: () => void;
  onRetire?: (batter: string) => void;
  big?: boolean;
  /** The scorer's phone: the two batters side by side, the bowler on one line under them. */
  compact?: boolean;
}) {
  const bowler = inn.bowlers.find((b) => b.id === inn.bowler);
  const batters = [inn.striker, inn.nonStriker].filter((id): id is string => id !== null);
  const photos = usePhotos();
  if (compact) {
    const figures = bowler ? `${oversText(bowler.balls)}-${bowler.maidens}-${bowler.runs}-${bowler.wickets}` : '';
    return (
      <View style={s.pairCard}>
        <View style={s.pair}>
          {batters.map((id) => {
            const b = inn.batters.find((x) => x.id === id);
            const onStrike = id === inn.striker;
            const name = playerName(match, id);
            const photo = photoFor(photos, name);
            const strike = b && b.balls ? ((b.runs * 100) / b.balls).toFixed(0) : '–';
            return (
              <View
                key={id}
                accessibilityLabel={`${name}${onStrike ? ', on strike' : ', at the other end'}, ${b?.runs ?? 0} off ${b?.balls ?? 0}`}
                style={[s.bat, onStrike && s.batOn]}
              >
                {/* The batter themself, standing at the side of their card under their name: a big moment, so the
                    picture, not a disc. */}
                {photo ? (
                  <View pointerEvents="none" style={[s.batPhoto, !onStrike && { opacity: 0.55 }]}>
                    <PlayerPhoto uri={photo} />
                  </View>
                ) : null}
                <View style={s.batTop}>
                  {onStrike && <Icon name="cricket" size={13} color={colors.accentInk} />}
                  <Text numberOfLines={1} style={[s.batName, !onStrike && { color: colors.muted }]}>
                    {name}
                  </Text>
                </View>
                <Text style={[s.batRuns, !onStrike && { color: colors.muted }]}>
                  {b?.runs ?? 0}
                  <Text style={s.batBalls}> {b?.balls ?? 0}</Text>
                </Text>
                <View style={s.batFoot}>
                  <Text numberOfLines={1} style={s.batSr}>
                    SR {strike}
                    {b?.fours ? `  ·  ${b.fours}×4` : ''}
                    {b?.sixes ? `  ·  ${b.sixes}×6` : ''}
                  </Text>
                  {onRetire && (
                    <PressableScale accessibilityLabel={`Retire ${name}`} hitSlop={10} onPress={() => onRetire(id)} style={s.batRetire}>
                      <Icon name="walk" size={13} color={colors.faint} />
                    </PressableScale>
                  )}
                </View>
              </View>
            );
          })}
          {inn.nonStriker && onSwap && (
            <View pointerEvents="box-none" style={s.swapWrap}>
              <PressableScale accessibilityLabel="Swap strike" hitSlop={6} scaleTo={0.88} onPress={onSwap} style={s.swap}>
                <Icon name="swap-horizontal" size={15} color={colors.text} />
              </PressableScale>
            </View>
          )}
        </View>
        <View
          style={s.bowlLine}
          accessibilityLabel={
            bowler
              ? `${playerName(match, inn.bowler)} bowling, ${oversText(bowler.balls)} overs, ${bowler.maidens} maidens, ${bowler.runs} runs, ${bowler.wickets} wickets`
              : 'Pick a bowler'
          }
        >
          {inn.bowler ? (
            <View>
              <PlayerAvatar name={playerName(match, inn.bowler)} size={26} />
              <View style={s.bowlBadge}>
                <Icon name="baseball" size={9} color={colors.danger} />
              </View>
            </View>
          ) : (
            <Icon name="baseball" size={14} color={colors.danger} />
          )}
          <Text numberOfLines={1} style={s.bowlName}>
            {inn.bowler ? playerName(match, inn.bowler) : 'Pick a bowler'}
          </Text>
          {bowler && (
            <Text style={s.bowlFigs}>{figures}</Text>
          )}
        </View>
      </View>
    );
  }
  const av = big ? 46 : 40;
  return (
    <View style={s.creaseCard}>
      <View style={s.cHead}>
        <Text style={s.cHeadText}>
          At the crease
        </Text>
      </View>
      {batters.map((id, n) => {
        const b = inn.batters.find((x) => x.id === id);
        const onStrike = id === inn.striker;
        const name = playerName(match, id);
        const strike = b && b.balls ? ((b.runs * 100) / b.balls).toFixed(0) : '–';
        return (
          <View
            key={id}
            accessibilityLabel={`${name}${onStrike ? ', on strike' : ', at the other end'}, ${b?.runs ?? 0} off ${b?.balls ?? 0}`}
            style={s.batter}
          >
            {n > 0 && <View style={s.rowSep} />}
            <View>
              <PlayerAvatar name={name} size={av} />
              {onStrike && (
                <View style={s.strikeBadge}>
                  <Icon name="cricket" size={11} color={colors.onAccent} />
                </View>
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={[s.name, !onStrike && { color: colors.muted }]}>
                {name}
              </Text>
              <View style={s.metaRow}>
                <Text style={s.meta} numberOfLines={1}>
                  4s {b?.fours ?? 0} · 6s {b?.sixes ?? 0} · SR {strike}
                </Text>
                {onRetire && (
                  <PressableScale accessibilityLabel={`Retire ${name}`} hitSlop={7} onPress={() => onRetire(id)} style={s.retire}>
                    <Text style={s.retireText}>Retire</Text>
                  </PressableScale>
                )}
              </View>
            </View>
            <Text style={[s.runs, !onStrike && { color: colors.muted }]}>
              {b?.runs ?? 0}
              <Text style={s.balls}> {b?.balls ?? 0}</Text>
            </Text>
          </View>
        );
      })}
      <View style={s.bowlerRow}>
        {inn.bowler ? (
          <View>
            <PlayerAvatar name={playerName(match, inn.bowler)} size={big ? 44 : 36} />
            <View style={s.bowlerBadge}>
              <Icon name="baseball" size={10} color={colors.danger} />
            </View>
          </View>
        ) : (
          <View style={s.bowlerIcon}>
            <Icon name="baseball" size={16} color={colors.danger} />
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={s.bowlerName}>
            {inn.bowler ? playerName(match, inn.bowler) : 'Pick a bowler'}
          </Text>
          <Text style={s.meta}>Bowling{bowler ? ` · econ ${rate(bowler.runs, bowler.balls)}` : ''}</Text>
        </View>
        {bowler && (
          <View style={{ alignItems: 'flex-end' }} accessibilityLabel={`Figures ${oversText(bowler.balls)} overs, ${bowler.maidens} maidens, ${bowler.runs} runs, ${bowler.wickets} wickets`}>
            <Text style={s.figures}>
              {bowler.wickets}
              <Text style={s.figuresRuns}>/{bowler.runs}</Text>
            </Text>
            <Text style={s.figuresSub}>
              {oversText(bowler.balls)} ov{bowler.maidens ? ` · ${bowler.maidens} md` : ''}
            </Text>
          </View>
        )}
        {inn.nonStriker && onSwap && <IconButton icon="swap-vertical" label="Swap strike" onPress={onSwap} />}
      </View>
    </View>
  );
}

// ─── This over and the overs before it ───────────────────────────────────────

/** An empty slot in the over: a dashed ring where the ball will go. */
function Slot({ size }: { size: number }) {
  return <View style={[s.slot, { width: size, height: size, borderRadius: size / 2 }]} />;
}

/**
 * This over's six balls: tap one to fix it. Between overs, until the next bowler is chosen, the last over stays on
 * show; once they are, it's the new over's six empty slots, waiting for the first ball. Empty
 * slots are dashed, the over's total sits at the end. `docked` is the slimmer form that sits on the pad.
 */
export function ThisOver({
  s: inn,
  match,
  onEdit,
  stacked,
  docked,
}: {
  s: InningsState;
  match?: Match;
  onEdit?: (b: BallView) => void;
  stacked?: boolean;
  docked?: boolean;
}) {
  const current = inn.overs[inn.overs.length - 1] ?? [];
  const showLast = current.length === 0 && inn.overs.length > 1 && !inn.bowler;
  const balls = showLast ? inn.overs[inn.overs.length - 2] : current;
  const totals = inn.overTotals[inn.overTotals.length - (showLast ? 2 : 1)];
  const slots = showLast ? 0 : Math.max(0, 6 - (inn.legalBalls % 6 === 0 && current.length === 0 ? 0 : inn.legalBalls % 6));
  const overNo = Math.floor(inn.legalBalls / 6) + (showLast ? 0 : 1);
  const size = docked ? (balls.length + slots > 6 ? 32 : 36) : stacked ? 40 : 42;
  const strip = useRef<ScrollViewInstance>(null);
  const bowlerId = inn.overBowlers[overNo - 1]?.[0] ?? inn.bowler;
  const runs = totals?.runs ?? 0;
  return (
    <View style={[s.over, docked && s.overDocked]} accessibilityLabel={`${showLast ? 'Last over' : `Over ${overNo}`}, ${runs} runs`}>
      {!docked && (
        <View style={s.overHead}>
          <Text style={s.overTitle} numberOfLines={1}>
            {showLast ? 'Last over' : `Over ${overNo}`}
            {match && bowlerId ? <Text style={s.overBowler}> {playerName(match, bowlerId)}</Text> : null}
          </Text>
          <Text style={s.overTotalNum}>
            {runs}
            <Text style={s.overTotalLabel}> {runs === 1 ? 'run' : 'runs'}</Text>
          </Text>
        </View>
      )}
      <View style={s.overRow}>
        {docked && (
          <View style={s.dockLabel}>
            <Text style={s.dockOver}>{showLast ? 'Last' : 'Over'}</Text>
            {!showLast && <Text style={s.dockOverNo}>{overNo}</Text>}
          </View>
        )}
        {docked ? (
          // On the pad the over stays on one line: a long one (wides, no balls) slides, the newest ball in view.
          <ScrollView
            ref={strip}
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flex: 1 }}
            contentContainerStyle={[s.chips, s.chipsDocked]}
            onContentSizeChange={() => strip.current?.scrollToEnd({ animated: true })}
          >
          {balls.map((b, i) => (
            <PressableScale
              key={`${inn.overs.length}-${i}`}
              scaleTo={0.85}
              hitSlop={4}
              accessibilityLabel={`Fix ball ${i + 1}`}
              disabled={!onEdit}
              dimWhenDisabled={false}
              onPress={() => onEdit?.(b)}
            >
              <BallChipLazy ball={b} size={size} animate={!showLast && i === balls.length - 1} />
            </PressableScale>
          ))}
          {Array.from({ length: slots }, (_, i) => (
            <Slot key={`e${i}`} size={size} />
          ))}
          </ScrollView>
        ) : (
          <View style={s.chips}>
          {balls.map((b, i) => (
            <PressableScale
              key={`${inn.overs.length}-${i}`}
              scaleTo={0.85}
              hitSlop={4}
              accessibilityLabel={`Fix ball ${i + 1}`}
              disabled={!onEdit}
              dimWhenDisabled={false}
              onPress={() => onEdit?.(b)}
            >
              <BallChipLazy ball={b} size={size} animate={!showLast && i === balls.length - 1} />
            </PressableScale>
          ))}
          {Array.from({ length: slots }, (_, i) => (
            <Slot key={`e${i}`} size={size} />
          ))}
          </View>
        )}
        {docked && (
          <View style={s.dockTotal}>
            <Text style={s.overTotalNum}>{runs}</Text>
            <Text style={s.dockRuns}>{runs === 1 ? 'run' : 'runs'}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

/** The last few overs as small tiles: runs, a dot for each wicket. Tap one to fix it. */
export function RecentStrip({ s: inn, onOpen }: { s: InningsState; onOpen?: (over: number) => void }) {
  const current = inn.overs[inn.overs.length - 1] ?? [];
  const skip = current.length === 0 && inn.overs.length > 1 ? 2 : 1;
  const done = inn.overs.slice(0, Math.max(0, inn.overs.length - skip));
  if (!done.length) return null;
  const shown = done.map((_, i) => i).slice(-5);
  const peak = Math.max(6, ...shown.map((i) => inn.overTotals[i]?.runs ?? 0));
  return (
    <View style={s.recent}>
      <Text style={s.recentLabel}>
        Earlier <Text style={s.recentSub}>overs</Text>
      </Text>
      <View style={s.recentTiles}>
        {shown.map((i) => {
          const t = inn.overTotals[i] ?? { runs: 0, wickets: 0 };
          return (
            <PressableScale
              key={i}
              scaleTo={0.92}
              accessibilityLabel={`Over ${i + 1}: ${plural(t.runs, 'run')}${t.wickets ? `, ${plural(t.wickets, 'wicket')}` : ''}`}
              disabled={!onOpen}
              dimWhenDisabled={false}
              onPress={() => onOpen?.(i)}
              wrapStyle={{ flex: 1 }}
              style={s.tile}
            >
              <Text style={s.tileNo}>Over {i + 1}</Text>
              <Text style={[s.tileRuns, t.runs >= 10 && { color: colors.accentInk }]}>{t.runs}</Text>
              <View style={s.tileBar}>
                <View style={[s.tileFill, { width: `${Math.max(8, (t.runs / peak) * 100)}%`, backgroundColor: t.runs >= 10 ? colors.accent : colors.borderHi }]} />
              </View>
              <View style={s.tileW}>
                {Array.from({ length: Math.min(t.wickets, 3) }, (_, w) => (
                  <View key={w} style={s.wDot} />
                ))}
              </View>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

/** The overs before this one, newest first, for the scoring panel on a big screen. */
export function RecentOvers({ match, s: inn, count }: { match: Match; s: InningsState; count: number }) {
  const current = inn.overs[inn.overs.length - 1] ?? [];
  const skip = current.length === 0 && inn.overs.length > 1 ? 2 : 1;
  const done = inn.overs.slice(0, Math.max(0, inn.overs.length - skip));
  if (!done.length) return null;
  const shown = done.map((balls, i) => ({ balls, i })).slice(-count).reverse();
  return (
    <View style={{ gap: space.sm }}>
      <Text style={s.recentLabel}>
        Earlier <Text style={s.recentSub}>overs</Text>
      </Text>
      {shown.map(({ balls, i }) => (
        <View key={i} style={s.recentRow}>
          <Text style={s.recentNo}>{i + 1}</Text>
          <View style={s.recentBalls}>
            {balls.map((b, j) => (
              <BallChipLazy key={j} ball={b} size={26} />
            ))}
          </View>
          <Text numberOfLines={1} style={s.recentMeta}>
            {plural(inn.overTotals[i]?.runs ?? 0, 'run')} · {playerName(match, inn.overBowlers[i]?.[0] ?? null)}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Above the pad on a big screen: which ball is next, and who's bowling it to whom. */
export function NextBall({ match, s: inn }: { match: Match; s: InningsState }) {
  const ball = `${Math.floor(inn.legalBalls / 6)}.${(inn.legalBalls % 6) + 1}`;
  return (
    <View style={s.nextBall}>
      <Text style={s.recentLabel}>
        Next ball <Text style={s.recentSub}>{ball}</Text>
      </Text>
      <View style={s.nextRow}>
        {inn.bowler && <PlayerAvatar name={playerName(match, inn.bowler)} size={32} />}
        <Text numberOfLines={1} style={s.nextText}>
          {inn.bowler ? playerName(match, inn.bowler) : 'Pick a bowler'}
          <Text style={s.nextTo}> to </Text>
          {playerName(match, inn.striker)}
        </Text>
        {inn.striker && <PlayerAvatar name={playerName(match, inn.striker)} size={32} />}
      </View>
    </View>
  );
}

const WHITE = '#FFFFFF';
const s = StyleSheet.create({
  // On the flood, or its own panel in the sides' colours.
  bare: { gap: space.md, paddingTop: space.xs, paddingBottom: space.sm },
  shell: { borderRadius: 28, padding: space.lg, overflow: 'hidden', gap: space.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  crestDisc: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.35)' },
  team: { color: WHITE, fontSize: 20, lineHeight: 24, ...font.heavy, letterSpacing: -0.4 },
  against: { color: 'rgba(255,255,255,0.78)', fontSize: 13, ...font.medium },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 26, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.22)' },
  liveText: { color: WHITE, fontSize: 12, ...font.bold },
  scoreRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: -space.xs },
  score: { color: WHITE, ...font.heavy, ...type.num },
  wickets: { color: 'rgba(255,255,255,0.58)', ...font.heavy, letterSpacing: -1.5, ...type.num, marginBottom: 10 },
  delta: { position: 'absolute', right: -14, top: 0, color: WHITE, ...font.heavy, fontSize: 24 },
  targetBox: { alignItems: 'flex-end', paddingBottom: 14 },
  targetLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 13, ...font.medium },
  targetValue: { color: WHITE, fontSize: 30, lineHeight: 34, ...font.heavy, letterSpacing: -1, ...type.num },
  progress: { height: 5, backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: WHITE, borderRadius: 3 },
  notch: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: 'rgba(0,0,0,0.18)' },
  panel: { borderRadius: 22, padding: space.lg, gap: space.md },
  chanceRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  chanceLabel: { color: WHITE, fontSize: 13, ...font.semibold, ...type.num },
  chanceTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  chanceFill: { height: '100%', backgroundColor: WHITE, borderRadius: 3 },
  foot: { gap: space.sm },
  footPills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  takeaway: { color: WHITE, fontSize: 15, lineHeight: 20, ...font.semibold },

  // The scorer's compact board.
  compact: { gap: 6, paddingTop: 2, paddingBottom: space.xs },
  cTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  cTeam: { flex: 1, color: WHITE, fontSize: 17, ...font.heavy, letterSpacing: -0.3 },
  cVs: { color: 'rgba(255,255,255,0.72)', fontSize: 15, ...font.medium, letterSpacing: 0 },
  cScoreRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  cScore: { flexDirection: 'row', alignItems: 'flex-end' },
  cSlash: { fontSize: 40, lineHeight: 44, marginBottom: 12, marginLeft: 2 },
  cWickets: { fontSize: 40, lineHeight: 48, marginBottom: 8 },
  cOvers: { alignItems: 'flex-end', paddingBottom: 14 },
  cOversNum: { color: WHITE, fontSize: 28, lineHeight: 32, ...font.heavy, letterSpacing: -0.8, ...type.num },
  cOversOf: { color: 'rgba(255,255,255,0.65)', fontSize: 15, ...font.semibold, letterSpacing: 0 },
  cRate: { color: 'rgba(255,255,255,0.8)', fontSize: 13, ...font.semibold, ...type.num },
  cChase: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.sm, marginTop: 4 },
  cNeed: { flexShrink: 1, color: WHITE, fontSize: 24, lineHeight: 30, ...font.heavy, letterSpacing: -0.6, ...type.num },
  cOff: { color: 'rgba(255,255,255,0.8)', ...font.bold },
  cAsk: { color: 'rgba(255,255,255,0.85)', fontSize: 13, ...font.semibold, ...type.num },
  cQuiet: { color: 'rgba(255,255,255,0.75)', fontSize: 13, lineHeight: 18, ...font.medium, ...type.num },

  // The scorer's pair: two tiles side by side, the striker's ringed, the swap between them, the bowler under.
  pairCard: { backgroundColor: colors.surface, borderRadius: 24, padding: space.sm, gap: space.sm },
  pair: { flexDirection: 'row', gap: space.sm },
  bat: { flex: 1, minWidth: 0, borderRadius: 18, paddingHorizontal: space.md, paddingVertical: 10, backgroundColor: colors.surfaceHi, borderWidth: 2, borderColor: 'transparent', overflow: 'hidden' },
  batPhoto: { position: 'absolute', right: -6, bottom: 0, top: 30, width: '52%' },
  bowlBadge: { position: 'absolute', right: -3, bottom: -3, width: 14, height: 14, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  batOn: { borderColor: colors.accent },
  batTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  batName: { flex: 1, color: colors.text, fontSize: 15, ...font.semibold },
  batRuns: { color: colors.text, fontSize: 30, lineHeight: 36, ...font.heavy, letterSpacing: -1, ...type.num },
  batBalls: { fontSize: 14, ...font.semibold, letterSpacing: 0, color: colors.faint },
  batFoot: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  batSr: { flex: 1, color: colors.faint, fontSize: 11, ...font.medium, ...type.num },
  batRetire: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.inset },
  swapWrap: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  swap: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderHi },
  bowlLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, height: 36 },
  bowlName: { flex: 1, color: colors.text, fontSize: 15, ...font.semibold },
  bowlFigs: { color: colors.text, fontSize: 15, ...font.heavy, ...type.num },

  // At the crease: a calm grouped card, the striker's row in full ink, the bowler's on an inset.
  creaseCard: { backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden', paddingBottom: space.sm },
  cHead: { paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: 2 },
  cHeadText: { color: colors.text, fontSize: 17, ...font.semibold },
  cHeadSub: { color: colors.faint, fontSize: 13, ...font.regular },
  rowSep: { position: 'absolute', top: 0, right: 0, left: space.lg + 52, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  batter: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: space.lg, gap: space.md },
  strikeBadge: { position: 'absolute', right: -4, bottom: -3, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 1 },
  // 24 tall and 7 of slop all round: a 38 target without crowding the name.
  retire: { paddingHorizontal: 10, height: 24, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.inset },
  retireText: { color: colors.muted, fontSize: 12, ...font.semibold },
  name: { color: colors.text, fontSize: 17, ...font.semibold, flexShrink: 1 },
  meta: { color: colors.faint, fontSize: 13, ...font.regular, ...type.num, flexShrink: 1 },
  runs: { color: colors.text, fontSize: 34, lineHeight: 40, ...font.heavy, letterSpacing: -1, ...type.num },
  balls: { fontSize: 15, ...font.semibold, letterSpacing: 0, color: colors.faint },
  bowlerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginHorizontal: space.sm, marginTop: 4, paddingHorizontal: space.sm, paddingVertical: 10, borderRadius: 18, backgroundColor: colors.inset },
  bowlerIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.dangerDim, alignItems: 'center', justifyContent: 'center' },
  bowlerBadge: { position: 'absolute', right: -3, bottom: -3, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  bowlerName: { color: colors.text, fontSize: 17, ...font.semibold },
  figures: { color: colors.text, fontSize: 26, lineHeight: 30, ...font.heavy, letterSpacing: -0.6, ...type.num },
  figuresRuns: { fontSize: 17, color: colors.muted, ...font.bold, letterSpacing: 0 },
  figuresSub: { color: colors.faint, fontSize: 12, ...font.medium, ...type.num },

  over: { backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: space.md },
  overDocked: { backgroundColor: 'transparent', padding: 0, borderRadius: 0 },
  overHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.sm },
  overTitle: { flex: 1, color: colors.text, fontSize: 17, ...font.semibold },
  overBowler: { color: colors.faint, fontSize: 15, ...font.regular },
  overTotalNum: { color: colors.text, fontSize: 22, lineHeight: 26, ...font.heavy, ...type.num },
  overTotalLabel: { color: colors.faint, fontSize: 13, ...font.medium },
  overRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-start', alignItems: 'center' },
  chipsDocked: { flex: 0, flexWrap: 'nowrap', paddingVertical: 2 },
  slot: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderHi },
  dockLabel: { alignItems: 'center', minWidth: 34 },
  dockOver: { color: colors.faint, fontSize: 12, ...font.medium },
  dockOverNo: { color: colors.text, fontSize: 18, lineHeight: 20, ...font.heavy, ...type.num },
  dockTotal: { alignItems: 'center', minWidth: 36 },
  dockRuns: { color: colors.faint, fontSize: 12, ...font.medium, marginTop: -2 },

  recent: { gap: space.sm },
  recentLabel: { color: colors.text, fontSize: 17, ...font.semibold },
  recentSub: { color: colors.faint, ...font.regular },
  recentTiles: { flexDirection: 'row', gap: space.sm },
  tile: { backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 8, gap: 3, alignItems: 'center' },
  tileNo: { color: colors.faint, fontSize: 12, ...font.medium },
  tileRuns: { color: colors.text, fontSize: 20, lineHeight: 24, ...font.heavy, ...type.num },
  tileBar: { alignSelf: 'stretch', height: 3, borderRadius: 2, backgroundColor: colors.inset, overflow: 'hidden' },
  tileFill: { height: 3, borderRadius: 2 },
  tileW: { flexDirection: 'row', gap: 2, height: 6 },
  wDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.danger },

  recentRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  recentNo: { width: 20, color: colors.faint, fontSize: 15, ...font.bold, ...type.num },
  recentBalls: { flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1, gap: 4 },
  recentMeta: { flex: 1, minWidth: 0, textAlign: 'right', color: colors.muted, fontSize: 13, ...font.regular },
  nextBall: { gap: space.sm },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  nextText: { flex: 1, minWidth: 0, color: colors.text, fontSize: 17, ...font.semibold },
  nextTo: { color: colors.faint, ...font.regular, fontSize: 15 },
});
