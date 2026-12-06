import { Icon } from '../../components/Icon.tsx';
import { TeamCrest } from '../../components/TeamCrest.tsx';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Fragment, useMemo, useRef, useState, type ReactElement } from 'react';
import { Animated, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerAvatar } from '../../components/Avatar.tsx';
import { AFTER_FLOOD, Flood, Glass, ScrollEdgeBar, useFloodEdge, FloodZone, FloodTintProvider } from '../../components/Glass.tsx';
import { CountUp, Rise, Tug } from '../../components/motion.tsx';
import { FormChips, RoleIcon, ROLE_NAME, useSquadByName } from '../../components/TeamsX.tsx';
import { Stars } from '../../components/Stars.tsx';
import { NameSuggestions } from '../../components/NameSuggestions.tsx';
import { FormBadge } from '../../components/Ratings.tsx';
import { Columns, Page, useLayout, widePad } from '../../components/layout.tsx';
import { BigTitle, Button, Card, Chip, FadeIn, PressableScale, Screen, SectionLabel, Segmented, Sheet, useToast, WideHead, type IconName } from '../../components/ui.tsx';
import { LINEUP_IMAGE, lineupFileName, lineupHtml } from '../../engine/lineup.ts';
import { DEFAULT_SQUAD, overall } from '../../engine/squad.ts';
import {
  applyFix,
  evenSides,
  nameKey,
  rebalance,
  recentResults,
  sideStrength,
  strengthOf,
  strengths,
  type Fix,
  type SavedLineup,
  type SideStrength,
  type Strength,
} from '../../engine/teams.ts';
import { allSeries, isPlaceholder, seriesWon } from '../../engine/stats.ts';
import { teamProfile } from '../../engine/teamPage.ts';
import type { Match, Team } from '../../engine/types.ts';
import { newId, useMatches } from '../../store/matches.tsx';
import { saveReportImage } from '../../store/files.ts';
import { useSquad } from '../../store/squad.ts';
import { useAccess } from '../../store/sync.tsx';
import { colors, font, kitOf, ownTeamTheme, radius, space, type, sideTint, FIELD } from '../../theme.ts';
import { KitWall } from '../../components/Kit.tsx';

// The sides: how strong each is on current form, and two even sides from whoever turns up today.

const TINTS = [colors.accentInk, colors.violet];

/** A side's colour: its own when it has one, else the usual first or second. `ink` is that colour as text. */
const tintOf = (name: string, i: number) => ownTeamTheme(name)?.accent ?? TINTS[i % 2];
const inkOf = (name: string, i: number) => ownTeamTheme(name)?.ink ?? TINTS[i % 2];


/** The last results as pills on a side's colour: a win white, a loss a ghost, anything else outlined. */
function FormPills({ results, size = 22 }: { results: ('W' | 'L' | 'T' | 'D')[]; size?: number }) {
  if (!results.length) return null;
  return (
    <View style={styles.pills} accessibilityLabel={`Last ${results.length} results, newest first: ${results.join(' ')}`}>
      {results.map((r, i) => (
        <View
          key={i}
          style={[
            styles.pill,
            { width: size, height: size, borderRadius: size * 0.32 },
            r === 'W' ? { backgroundColor: '#FFFFFF' } : r === 'L' ? { backgroundColor: 'rgba(255,255,255,0.16)' } : { borderWidth: 1, borderColor: 'rgba(255,255,255,0.55)' },
          ]}
        >
          <Text style={[styles.pillText, { fontSize: size * 0.48 }, r === 'W' ? { color: 'rgba(0,0,0,0.78)' } : { color: '#FFFFFF' }]}>{r}</Text>
        </View>
      ))}
    </View>
  );
}

/** Changing a recommended side: rename it, pick a player to swap, or send one to the other side. */
type SideEdit = { other: string; picked: string | null; onRename: (name: string) => void; onPick: (player: string) => void; onMove: (player: string) => void };

/**
 * A side's strength in a few numbers, then its players best first, as a calm grouped list. With `edit`, the side can
 * be changed. `i` is which side it is (first or second), for its colour when it has none of its own. `byTotal` leads
 * with the players' strengths added up (what the sides are evened on) rather than their average.
 */
function SideCard({
  name,
  s,
  i: side,
  byTotal,
  captain,
  note,
  edit,
  tagged = [],
  results,
  onOpen,
  fill,
}: {
  /** As tall as its row, beside the other side. */
  fill?: boolean;
  /** Opens the side's own page. */
  onOpen?: () => void;
  name: string;
  s: SideStrength;
  i: number;
  byTotal?: boolean;
  captain?: string;
  note?: string;
  edit?: SideEdit;
  /** Players Crease suggests moving to even the sides up. */
  tagged?: string[];
  /** Their last results, newest first. */
  results?: ('W' | 'L' | 'T' | 'D')[];
}) {
  const isTagged = (n: string) => tagged.some((x) => nameKey(x) === nameKey(n));
  const isCaptain = (n: string) => Boolean(captain) && nameKey(captain!) === nameKey(n);
  const tint = tintOf(name, side);
  const teamInk = inkOf(name, side);
  const th = ownTeamTheme(name);
  const roster = useSquadByName();
  return (
    <Card style={[styles.sideCard, fill && { flex: 1 }]}>
      <View style={[styles.sideStripe, { backgroundColor: tint }]} />
      <View style={styles.sideHead}>
        <TeamCrest name={name} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          {edit ? (
            <TextInput
              value={name}
              onChangeText={edit.onRename}
              style={[styles.sideName, styles.sideNameInput]}
              maxLength={28}
              autoCapitalize="words"
              accessibilityLabel={`Rename ${name}`}
            />
          ) : onOpen ? (
            <PressableScale scaleTo={0.97} hitSlop={10} onPress={onOpen} accessibilityLabel={`${name} team page`} style={styles.sideLink}>
              <Text style={styles.sideName} numberOfLines={1}>
                {name}
              </Text>
              <Icon name="chevron-forward" size={15} color={colors.faint} />
            </PressableScale>
          ) : (
            <Text style={styles.sideName} numberOfLines={1}>
              {name}
            </Text>
          )}
          <Text style={styles.sideMeta} numberOfLines={2}>
            {s.players.length} players{note ? ` · ${note}` : ''}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          {byTotal ? (
            <>
              <CountUp value={s.total} format={(n) => n.toFixed(1)} style={[styles.power, { color: teamInk }]} />
              <Text style={styles.sideMeta}>Total · avg {s.power.toFixed(1)}</Text>
            </>
          ) : (
            <>
              <Text style={[styles.power, { color: teamInk }]}>
                <CountUp value={s.power} format={(n) => n.toFixed(1)} style={[styles.power, { color: teamInk }]} />
                <Text style={styles.powerOf}>/10</Text>
              </Text>
              <Text style={styles.sideMeta}>Strength</Text>
            </>
          )}
        </View>
      </View>
      {results && results.length > 0 && (
        <View style={styles.results}>
          <FormChips results={results} size={22} accent={th?.accent} onAccent={th?.onAccent} />
          <Text style={styles.sideMeta}>Last {results.length}, newest first</Text>
        </View>
      )}
      <View style={styles.facts}>
        {(
          [
            ['Form', s.form === null ? '–' : s.form.toFixed(1)],
            ['Batting', `${s.bat.toFixed(1)}★`],
            ['Bowling', `${s.bowl.toFixed(1)}★`],
            ['Bowlers', String(s.bowlers)],
            ['Keepers', String(s.keepers)],
          ] as [string, string][]
        ).map(([k, v]) => (
          <View key={k} style={styles.fact}>
            <Text style={styles.factValue} numberOfLines={1} adjustsFontSizeToFit>
              {v}
            </Text>
            <Text style={styles.factKey} numberOfLines={1}>
              {k}
            </Text>
          </View>
        ))}
      </View>
      {[...s.players].sort((p, q) => Number(isCaptain(q.name)) - Number(isCaptain(p.name))).map((p, i) => {
        const picked = edit?.picked !== null && edit?.picked !== undefined && nameKey(edit.picked) === nameKey(p.name);
        const sq = roster.get(nameKey(p.name));
        const row = (
          <>
            <PlayerAvatar name={p.name} size={40} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.playerName} numberOfLines={1}>
                {p.name}
                {isCaptain(p.name) ? <Text style={[styles.mark, { color: teamInk }]}>{'  '}C</Text> : null}
                {p.keeper ? <Text style={styles.mark}>{'  '}WK</Text> : null}
                {p.keepsSometimes ? <Text style={styles.markDim}>{'  '}(WK)</Text> : null}
                {p.guest ? <Text style={styles.markDim}>{'  '}Guest</Text> : null}
              </Text>
              {isTagged(p.name) && (
                <View style={styles.tag}>
                  <Icon name="swap-vertical" size={11} color={colors.gold} />
                  <Text style={styles.tagText}>Suggested: to even it up</Text>
                </View>
              )}
              {p.guest ? (
                <>
                  {p.form !== null && (
                    <View style={styles.subRow}>
                      <FormBadge form={p.form} />
                    </View>
                  )}
                  <Text style={styles.playerSub} numberOfLines={1}>
                    Not in the squad: counted as average
                  </Text>
                </>
              ) : (
                <>
                  {(sq || p.form !== null) && (
                    <View style={styles.subRow}>
                      {sq && <RoleIcon role={sq.role} size={18} />}
                      {sq && <Stars value={Math.max(1, Math.min(5, Math.round(overall(sq))))} size={11} />}
                      {p.form !== null && <FormBadge form={p.form} />}
                    </View>
                  )}
                  <Text style={styles.playerSub} numberOfLines={2}>
                    {sq ? `${ROLE_NAME[sq.role]} · ` : ''}Bat {p.bat}★ · Bowl {p.bowl}★{p.form === null ? ' · no matches yet' : ''}
                  </Text>
                </>
              )}
            </View>
            <Text style={styles.playerPower}>{p.power.toFixed(1)}</Text>
          </>
        );
        const rowStyle = [styles.player, picked && styles.picked];
        // The row picks the player; ⇅ sits beside it (a button can't hold another).
        return (
          <Rise key={p.name} index={Math.min(i, 9)} step={35}>
            {i > 0 && <View style={styles.hair} />}
            {edit ? (
              <View style={[rowStyle, { paddingVertical: 0 }]}>
                <PressableScale
                  scaleTo={0.99}
                  accessibilityLabel={picked ? `${p.name}, picked: tap a player in ${edit.other} to swap` : `Pick ${p.name} to swap`}
                  accessibilityState={{ selected: picked }}
                  onPress={() => edit.onPick(p.name)}
                  wrapStyle={{ flex: 1, minWidth: 0 }}
                  style={styles.pickArea}
                >
                  {row}
                </PressableScale>
                <PressableScale accessibilityLabel={`Move ${p.name} to ${edit.other}`} hitSlop={7} onPress={() => edit.onMove(p.name)} style={styles.move}>
                  <Icon name="swap-vertical" size={16} color={colors.muted} />
                </PressableScale>
              </View>
            ) : (
              <View style={rowStyle}>{row}</View>
            )}
          </Rise>
        );
      })}
    </Card>
  );
}

/** Which of two whole squads is stronger, player for player (their average: squads differ in size), and by how much. */
function verdict(names: [string, string], a: SideStrength, b: SideStrength): string {
  const d = Math.round(Math.abs(a.power - b.power) * 10) / 10;
  if (d < 0.2) return 'Dead level on form, player for player';
  return `${a.power > b.power ? names[0] : names[1]} ${d < 0.6 ? 'just ahead' : 'stronger'} by ${d.toFixed(1)} a player`;
}

/** The same verdict, short enough for the page's big title: "Royals just ahead on form". */
function headline(names: [string, string], a: SideStrength, b: SideStrength): string {
  const d = Math.round(Math.abs(a.power - b.power) * 10) / 10;
  if (d < 0.2) return 'Dead level on form';
  const lead = a.power > b.power ? names[0] : names[1];
  return `${ownTeamTheme(lead)?.label ?? lead} ${d < 0.6 ? 'just ahead' : 'stronger'} on form`;
}

/** The two usual sides (the club's own, else the last pair kept), then any other side kept from a one-off match. */
function splitSides<T extends { team: Team }>(sides: T[]): { usual: T[]; others: T[] } {
  const own = sides.filter((x) => ownTeamTheme(x.team.name));
  const usual = (own.length >= 2 ? own : [...own, ...sides.filter((x) => !own.includes(x))]).slice(0, 2);
  return { usual, others: sides.filter((x) => !usual.includes(x)) };
}

/**
 * The hero of the tab: a big card for each usual side in its own colours, its crest in a glass disc, its strength
 * huge, its record and its last five results. The whole card opens the side's page.
 */
function TeamDoors({ table }: { table: Map<string, Strength> }) {
  const { savedTeams, matches } = useMatches();
  const { wide } = useLayout();
  const { usual } = splitSides(savedTeams.filter((t) => t.players.length >= 2).map((team) => ({ team })));
  if (!usual.length) return null;
  return (
    <View style={[styles.doors, wide && { gap: space.lg }]}>
      {usual.map(({ team }, i) => {
        const t = teamProfile(matches, team.name);
        const power = sideStrength(team.players.filter((p) => !p.common).map((p) => strengthOf(table, p.name))).power;
        const form = recentResults(matches, team.name);
        const series = allSeries(matches).filter((x) => x.teams.some((n) => n.trim().toLowerCase() === team.name.trim().toLowerCase()));
        const titles = seriesWon(matches, team.name);
        return (
          <Rise key={team.id} index={i} step={110} style={{ flex: 1, minWidth: 0 }}>
            <PressableScale
              scaleTo={0.97}
              onPress={() => router.push({ pathname: '/team/[name]', params: { name: team.name } })}
              accessibilityRole="link"
              accessibilityLabel={`View team: ${team.name}`}
              wrapStyle={{ flex: 1, minWidth: 0 }}
              style={{ flex: 1 }}
            >
              {/* The card has its own colour, so the glass on it is the plain light glass, not the page flood's. */}
              <FloodTintProvider value={null}>
              <LinearGradient colors={sideTint(team.name)} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={[styles.door, wide && styles.doorWide, kitOf(team.name) && { borderColor: kitOf(team.name)!.gold, borderWidth: 1 }]}>
                {kitOf(team.name) && <KitWall kit={kitOf(team.name)!} opacity={0.15} hold={1} gone={1} />}
                <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']} locations={[0, 0.5]} style={StyleSheet.absoluteFill} />
                <Glass tone="onColor" style={[styles.doorDisc, wide && styles.doorDiscWide]}>
                  <TeamCrest name={team.name} size={wide ? 64 : 44} />
                </Glass>
                <Text style={[styles.doorName, kitOf(team.name) && { color: kitOf(team.name)!.type }, wide && { fontSize: 28, lineHeight: 32, minHeight: 64 }]} numberOfLines={2}>
                  {team.name}
                </Text>
                <View style={styles.doorPowerRow}>
                  <CountUp value={power} format={(n) => n.toFixed(1)} style={[styles.doorPower, wide && { fontSize: 88, lineHeight: 92, letterSpacing: -3.5 }]} />
                  <Text style={styles.doorOf}>/10</Text>
                </View>
                <Text style={styles.doorKey}>Strength</Text>
                <Text style={styles.doorRecord} numberOfLines={1}>
                  {t.played ? `${t.played} played · ${t.won}W ${t.lost}L` : 'No matches yet'}
                </Text>
                {series.length > 0 && (
                  <View style={styles.doorCups} accessibilityLabel={`${titles} series won`}>
                    <Icon name="trophy" size={13} color="#FFFFFF" />
                    <Text style={styles.doorCupsText}>{titles} series won</Text>
                  </View>
                )}
                {form.length > 0 && <FormPills results={form} size={wide ? 26 : 20} />}
                <Glass tone="onColor" style={styles.doorGo}>
                  <Text style={styles.doorGoText}>View team</Text>
                  <Icon name="arrow-forward" size={15} color="#FFFFFF" />
                </Glass>
              </LinearGradient>
              </FloodTintProvider>
            </PressableScale>
          </Rise>
        );
      })}
    </View>
  );
}

/** The comparison as a tug of war: whose squad is stronger, and the sentence that says it. */
function CompareCard({ a, b }: { a: { name: string; s: SideStrength }; b: { name: string; s: SideStrength } }) {
  const total = a.s.power + b.s.power || 1;
  const ta = tintOf(a.name, 0);
  const tb = tintOf(b.name, 1);
  return (
    <Card style={styles.compare}>
      <Text style={styles.verdict}>{verdict([a.name, b.name], a.s, b.s)}</Text>
      <View style={styles.compareRow}>
        {[a, b].map((x, i) => (
          <View key={x.name} style={[styles.compareSide, i === 1 && { alignItems: 'flex-end' }]}>
            <CountUp value={x.s.power} format={(n) => n.toFixed(1)} style={[styles.comparePower, { color: inkOf(x.name, i) }]} />
            <Text style={styles.compareName} numberOfLines={1}>
              {x.name}
            </Text>
          </View>
        ))}
      </View>
      <Tug edge={a.s.power / total} style={styles.tug} leftStyle={[styles.tugSide, { backgroundColor: ta, borderTopLeftRadius: 5, borderBottomLeftRadius: 5 }]} rightStyle={[styles.tugSide, { backgroundColor: tb, borderTopRightRadius: 5, borderBottomRightRadius: 5 }]} />
      <Text style={styles.compareHint}>Strength out of 10, averaged per player</Text>
    </Card>
  );
}

function StrengthView({ table }: { table: Map<string, Strength> }) {
  const { savedTeams, matches } = useMatches();
  const [showOthers, setShowOthers] = useState(false);
  const { wide, desk } = useLayout();
  const sides = savedTeams
    .map((t) => ({ team: t, s: sideStrength(t.players.filter((p) => !p.common).map((p) => strengthOf(table, p.name))) }))
    .filter((x) => x.team.players.length >= 2);
  if (!sides.length) {
    return (
      <Card>
        <Text style={styles.hint}>No saved sides yet.</Text>
      </Card>
    );
  }
  // The two usual sides first; any other side kept from a one-off match waits under Other sides.
  const { usual, others } = splitSides(sides);
  const [a, b] = usual;
  const card = (x: (typeof sides)[number], i: number) => (
    <SideCard fill={wide} name={x.team.name} s={x.s} i={i} onOpen={() => router.push({ pathname: '/team/[name]', params: { name: x.team.name } })} captain={x.team.players.find((p) => p.id === x.team.captain)?.name} results={recentResults(matches, x.team.name)} />
  );
  return (
    <View style={{ gap: space.md }}>
      {b && (
        <FadeIn>
          <CompareCard a={{ name: a.team.name, s: a.s }} b={{ name: b.team.name, s: b.s }} />
        </FadeIn>
      )}
      <SectionLabel sub="best first">Squads</SectionLabel>
      {/* On a tablet or laptop the two usual sides stand side by side, player against player. */}
      <Columns tablet={2} gap={space.md}>
        {usual.map((x, i) => (
          <FadeIn key={x.team.id} delay={60 + i * 60} style={wide && { flex: 1 }}>
            {card(x, i)}
          </FadeIn>
        ))}
      </Columns>
      {others.length > 0 && (
        <PressableScale
          scaleTo={0.98}
          onPress={() => setShowOthers(!showOthers)}
          accessibilityState={{ selected: showOthers }}
          accessibilityLabel={showOthers ? 'Hide the other sides' : `Show the other ${others.length} sides`}
          style={styles.fold}
        >
          <View style={styles.foldIcon}>
            <Icon name="people-outline" size={17} color={colors.accentInk} />
          </View>
          <Text style={styles.foldText}>Other sides</Text>
          <Text style={styles.foldCount}>{others.length}</Text>
          <Icon name={showOthers ? 'chevron-up' : 'chevron-down'} size={16} color={colors.faint} />
        </PressableScale>
      )}
      {showOthers &&
        (wide ? (
          <Columns tablet={2} laptop={desk ? 3 : 2} gap={space.md}>
            {others.map((x, i) => (
              <View key={x.team.id} style={{ flex: 1 }}>
                {card(x, i + 2)}
              </View>
            ))}
          </Columns>
        ) : (
          others.map((x, i) => <View key={x.team.id}>{card(x, i + 2)}</View>)
        ))}
      <Text style={styles.footnote}>
        Strength is out of 10: mostly each player’s form (their last five match ratings), steadied by their stars so one
        big game doesn’t swing it. A player with no matches yet plays to their stars.
      </Text>
    </View>
  );
}
/** One action under the sides, a row in a grouped list: an icon and its few words; `label` is the whole sentence for screen readers. */
function Action({ icon, text, label, onPress, armed, disabled }: { icon: IconName; text: string; label: string; onPress: () => void; armed?: boolean; disabled?: boolean }) {
  return (
    <PressableScale accessibilityLabel={label} disabled={disabled} scaleTo={0.98} onPress={onPress} style={styles.action}>
      <View style={[styles.actionIcon, armed && { backgroundColor: colors.gold }]}>
        <Icon name={icon} size={17} color={armed ? colors.onAccent : colors.accentInk} />
      </View>
      <Text style={[styles.actionText, armed && { color: colors.gold }]} numberOfLines={1}>
        {text}
      </Text>
    </PressableScale>
  );
}

/** Rows in one grouped card, a hairline between each, inset under the words. */
function Group({ rows }: { rows: (ReactElement | false | null | undefined)[] }) {
  const shown = rows.filter((r): r is ReactElement => Boolean(r));
  return (
    <View style={styles.group}>
      {shown.map((r, i) => (
        <Fragment key={i}>
          {i > 0 && <View style={[styles.hair, { marginLeft: 64 }]} />}
          {r}
        </Fragment>
      ))}
    </View>
  );
}

/** How a fix reads: "send Rajeev to Copan Strikers" or "swap Rajeev and Chirag Taneja". */
function fixText(fix: Fix, names: [string, string]) {
  return fix.kind === 'move' ? `send ${fix.player} to ${names[fix.to]}` : `swap ${fix.players[0]} and ${fix.players[1]}`;
}
const fixPlayers = (fix: Fix) => (fix.kind === 'move' ? [fix.player] : fix.players);

/** One kept line-up: its sides on today's form, and what can be done with it. */
function LineupCard({
  l,
  table,
  onStart,
  onEdit,
  onShare,
  onDelete,
  onStartAllowed,
  fill,
}: {
  /** As tall as its row. */
  fill?: boolean;
  l: SavedLineup;
  table: Map<string, Strength>;
  onStart: () => void;
  onEdit: () => void;
  onShare: () => void;
  /** Left out for those who may not do it. */
  onDelete?: () => void;
  onStartAllowed: boolean;
}) {
  const [arming, setArming] = useState(false);
  const s = l.sides.map((side) => sideStrength(side.players.map((n) => strengthOf(table, n))));
  return (
    <Card style={[{ gap: space.md }, fill && { flex: 1 }]}>
      <View style={styles.lineupHead}>
        <Text style={styles.lineupTitle} numberOfLines={1}>
          {l.sides[0].name} v {l.sides[1].name}
        </Text>
        <Text style={styles.count}>{new Date(l.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Text>
      </View>
      {l.sides.map((side, i) => (
        <View key={i} style={styles.lineupSide}>
          <Text style={[styles.lineupSideName, { color: inkOf(side.name, i) }]} numberOfLines={1}>
            {side.name} <Text style={styles.lineupTotal}>{s[i].total.toFixed(1)}</Text>
          </Text>
          <Text style={styles.hint} numberOfLines={2}>
            {side.players.map((n) => (side.captain && nameKey(n) === nameKey(side.captain) ? `${n} (c)` : n)).join(', ')}
          </Text>
        </View>
      ))}
      <Text style={styles.footnote}>Strength on today’s form.</Text>
      {onStartAllowed && <Button icon="play" label="Start a match" onPress={onStart} />}
      <View style={styles.wrap}>
        <Chip icon="create-outline" label="Edit" onPress={onEdit} />
        <Chip icon="share-outline" label="Share" onPress={onShare} />
        {onDelete && <Chip icon="trash-outline" tone="danger" label="Delete" onPress={() => setArming(true)} />}
      </View>
      {onDelete && (
        <Sheet visible={arming} onClose={() => setArming(false)} title="Delete this line-up?">
          <View style={{ gap: space.sm }}>
            <Text style={styles.hint}>
              {l.sides[0].name} v {l.sides[1].name} goes for everyone in the club. Matches played with it stay.
            </Text>
            <Button variant="danger" icon="trash-outline" label="Delete line-up" onPress={() => { setArming(false); onDelete(); }} />
            <Button variant="ghost" label="Cancel" onPress={() => setArming(false)} />
          </View>
        </Sheet>
      )}
    </Card>
  );
}

function RecommendView({ table }: { table: Map<string, Strength> }) {
  const { savedTeams, rememberTeams, matches } = useMatches();
  // Editors start matches from here; only the admin changes the usual sides or the saved line-ups.
  const access = useAccess();
  const { squad, lineups, saveLineup, deleteLineup } = useSquad();
  const toast = useToast();
  const { wide, desk } = useLayout();
  const everyone = useMemo(() => [...table.values()].sort((a, b) => a.name.localeCompare(b.name)), [table]);
  const [out, setOut] = useState<Set<string>>(new Set());
  const [guests, setGuests] = useState<string[]>([]);
  const [guestDraft, setGuestDraft] = useState('');
  const [captains, setCaptains] = useState<string[]>([]);
  const [seed, setSeed] = useState(1);
  const [saving, setSaving] = useState(false);
  // The sides as changed by hand, until who's playing, the captains or the shuffle change.
  const [edit, setEdit] = useState<[string[], string[]] | null>(null);
  // Players moved by hand: a suggestion to even things up leaves them where they were put.
  const [kept, setKept] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [renamed, setRenamed] = useState<[string?, string?]>([]);
  const playing = useMemo(
    () => [...everyone.filter((p) => !out.has(nameKey(p.name))), ...guests.map((g) => strengthOf(table, g))],
    [everyone, out, guests, table],
  );
  const caps = useMemo(() => captains.filter((c) => playing.some((p) => nameKey(p.name) === nameKey(c))), [captains, playing]);
  // Worked out again only when who's playing, the captains or the shuffle change: not on every redraw.
  const split = useMemo(() => (playing.length >= 2 ? evenSides(playing, seed, [caps[0], caps[1]]) : null), [playing, seed, caps]);
  const names: [string, string] = [renamed[0] ?? savedTeams[0]?.name ?? 'Team A', renamed[1] ?? savedTeams[1]?.name ?? 'Team B'];
  const lists: [string[], string[]] | null = useMemo(
    () => edit ?? (split ? [split.sides[0].map((p) => p.name), split.sides[1].map((p) => p.name)] : null),
    [edit, split],
  );
  const edited = edit !== null;
  const strength = lists ? (lists.map((l) => sideStrength(l.map((n) => strengthOf(table, n)))) as [SideStrength, SideStrength]) : null;
  // How far apart the sides are, on the measure the sides are evened on: the players' strengths added up. On the
  // average, a fair 6 v 5 (the five a little better each) would read as lopsided.
  const apart = !strength ? 0 : !edited && split ? split.gap : Math.round(Math.abs(strength[0].total - strength[1].total) * 10) / 10;
  const ahead = strength && strength[0].total > strength[1].total ? 0 : 1;
  /** Far enough apart to say they aren't even any more: about a player's worth between them. */
  const uneven = apart >= 1;
  const has = (list: string[], name: string) => list.some((n) => nameKey(n) === nameKey(name));
  // A pick only counts while that player is still on a side.
  const pickedNow = picked && lists && (has(lists[0], picked) || has(lists[1], picked)) ? picked : null;
  // After a change by hand: the one change that would even it up again, leaving the hand-moved players be.
  const suggestion = useMemo(() => (edited && lists ? rebalance(lists, table, kept) : null), [edited, lists, table, kept]);
  /** Each side's captain: whichever picked captain is on it now. */
  const captainOf = (i: number) => caps.find((c) => lists && has(lists[i], c));
  const sideOf = (name: string) => (lists && has(lists[0], name) ? 0 : 1);

  /** Anything that changes who's playing or how they're led starts a fresh suggestion. */
  const fresh = () => {
    setEdit(null);
    setKept([]);
    setPicked(null);
    setSaving(false);
  };
  const change = (next: [string[], string[]], moved: string[]) => {
    setEdit(next);
    setKept((k) => [...k.filter((x) => !moved.some((m) => nameKey(m) === nameKey(x))), ...moved]);
    setPicked(null);
    setSaving(false);
  };
  /** Send one player to the other side. */
  const move = (name: string) => {
    const from = sideOf(name);
    const next = applyFix(lists!, { kind: 'move', player: name, to: (1 - from) as 0 | 1 });
    if (!next[from].length) return toast.show('A side needs at least one player.', 'info');
    if (next[1 - from].length > 11) return toast.show(`${names[1 - from]} already have 11. Swap two players instead.`, 'info');
    change(next, [name]);
    toast.show(`${name} moved to ${names[1 - from]}`, 'info');
  };
  /** Pick a player, then one on the other side: they change places. */
  const pick = (name: string) => {
    if (!pickedNow || sideOf(pickedNow) === sideOf(name)) return setPicked(pickedNow && nameKey(pickedNow) === nameKey(name) ? null : name);
    const [a, b] = sideOf(pickedNow) === 0 ? [pickedNow, name] : [name, pickedNow];
    change(applyFix(lists!, { kind: 'swap', players: [a, b] }), [a, b]);
    toast.show(`${pickedNow} and ${name} swapped`, 'info');
  };
  const evenUp = () => {
    if (!suggestion) return;
    change(applyFix(lists!, suggestion.fix), fixPlayers(suggestion.fix));
    toast.show(`Done: ${fixText(suggestion.fix, names)}`, 'success');
  };

  const toggle = (name: string) => {
    const k = nameKey(name);
    setOut((s) => {
      const next = new Set(s);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
    fresh();
  };
  const toggleCaptain = (name: string) => {
    setCaptains((c) => (c.includes(name) ? c.filter((x) => x !== name) : [...c, name].slice(-2)));
    fresh();
  };
  /** Nobody playing: a clean start to tap today's players in. */
  const clearAll = () => {
    setOut(new Set(everyone.map((p) => nameKey(p.name))));
    setGuests([]);
    fresh();
  };
  /**
   * Whoever played the newest match with named players (one set up with blanks doesn't count), both sides; anyone the
   * squad doesn't know comes in as a guest.
   */
  const named = (m: Match) => [...new Set(m.teams.flatMap((t) => t.players.map((p) => p.name.trim())).filter((n) => n && !isPlaceholder(n)))];
  const lastMatch = useMemo(() => [...matches].sort((a, b) => b.createdAt - a.createdAt).find((m) => named(m).length >= 2), [matches]);
  const sameAsLast = () => {
    if (!lastMatch) return;
    const names = named(lastMatch);
    setOut(new Set(everyone.filter((p) => !has(names, p.name)).map((p) => nameKey(p.name))));
    setGuests(names.filter((n) => !table.has(nameKey(n)) && strengthOf(table, n).guest));
    fresh();
    toast.show(`Playing: everyone from ${lastMatch.teams[0].name} v ${lastMatch.teams[1].name}`, 'info');
  };
  const addGuest = () => {
    const name = guestDraft.trim().replace(/\s+/g, ' ');
    if (!name) return;
    if (playing.some((p) => nameKey(p.name) === nameKey(name))) return toast.show(`${name} is already playing.`, 'info');
    // Someone in the squad who was left out comes back in instead of joining as a guest.
    if (table.has(nameKey(name))) setOut((s) => new Set([...s].filter((k) => k !== nameKey(name))));
    else setGuests((g) => [...g, name]);
    setGuestDraft('');
    fresh();
  };

  type SideDraft = { name: string; players: string[]; captain?: string };
  /** Two sides as the match setup takes them: captain first, the first keeper keeping. */
  const draftsOf = (sides: SideDraft[]) =>
    sides.map((side, i) => {
      const cap = side.captain && has(side.players, side.captain) ? side.captain : undefined;
      const players = cap ? [cap, ...side.players.filter((n) => nameKey(n) !== nameKey(cap))] : side.players;
      const keeper = players.findIndex((n) => strengthOf(table, n).keeper);
      return { name: side.name.trim() || (i ? 'Team B' : 'Team A'), players, captain: cap ? 0 : undefined, keeper: keeper >= 0 ? keeper : undefined };
    });
  const current = (): SideDraft[] => lists!.map((players, i) => ({ name: names[i], players, captain: captainOf(i) }));
  const start = (sides: SideDraft[]) => router.push({ pathname: '/new', params: { sides: JSON.stringify(draftsOf(sides)) } });

  /** Save them as the two usual sides. A side keeps its id and its players' ids only while it keeps its name. */
  const save = () => {
    const teams = draftsOf(current()).map((d, i): Team => {
      const was = savedTeams.find((t) => nameKey(t.name) === nameKey(d.name));
      const side = d.players.map((n) => strengthOf(table, n));
      const players = side.map((p) => ({
        id: was?.players.find((x) => nameKey(x.name) === nameKey(p.name))?.id ?? newId(),
        name: p.name,
        role: squad.find((s) => nameKey(s.name) === nameKey(p.name))?.role ?? DEFAULT_SQUAD.find((s) => nameKey(s.name) === nameKey(p.name))?.role,
      }));
      const idOf = (name?: string) => players.find((p) => name && nameKey(p.name) === nameKey(name))?.id;
      return { id: was?.id ?? newId(), name: d.name, players, captain: idOf(captainOf(i)), keeper: idOf(side.find((p) => p.keeper)?.name) };
    });
    rememberTeams(teams);
    setSaving(false);
    toast.show(`${names[0]} and ${names[1]} saved with these players`, 'success');
  };
  /** Keep the line-up for later, unless the very same one is already kept. */
  const keep = () => {
    const sides = current().map((s) => ({ ...s, players: [...s.players] })) as SavedLineup['sides'];
    const key = (s: SideDraft) => `${nameKey(s.name)}|${s.players.map(nameKey).sort().join()}`;
    if (lineups.some((l) => l.sides.every((s, i) => key(s) === key(sides[i])))) return toast.show('That line-up is already saved.', 'info');
    saveLineup({ id: newId(), createdAt: Date.now(), sides });
    toast.show('Line-up saved. It’s under Saved line-ups below.', 'success');
  };
  /** A saved line-up back in the editor: its players playing, its captains leading, its names on the sides. */
  const load = (l: SavedLineup) => {
    const all = [...l.sides[0].players, ...l.sides[1].players];
    setOut(new Set(everyone.filter((p) => !has(all, p.name)).map((p) => nameKey(p.name))));
    setGuests(all.filter((n) => !table.has(nameKey(n))));
    setCaptains(l.sides.map((s) => s.captain).filter((c): c is string => Boolean(c)));
    setRenamed([l.sides[0].name, l.sides[1].name]);
    setEdit([[...l.sides[0].players], [...l.sides[1].players]]);
    setKept(all);
    setPicked(null);
    setSaving(false);
    toast.show('Line-up loaded: change it below.', 'info');
  };

  /** The line-up as a picture, to post in the group. */
  const share = async (sides: SideDraft[]) => {
    try {
      toast.show('Making the picture…', 'info');
      const pair = sides as [SideDraft, SideDraft];
      const result = await saveReportImage(lineupFileName(pair), lineupHtml(pair, table, new Date(), [ownTeamTheme(pair[0].name)?.accent, ownTeamTheme(pair[1].name)?.accent]), LINEUP_IMAGE);
      if (result === 'downloaded') toast.show('Line-up picture saved to your downloads', 'success');
      if (result === 'shared') toast.show('Line-up picture ready to send', 'success');
    } catch {
      toast.show('Couldn’t make the picture. Try again.', 'error');
    }
  };

  const tagged = suggestion ? fixPlayers(suggestion.fix) : [];
  return (
    <View style={{ gap: space.md }}>
      {/* A tablet or laptop: who's playing and the captains side by side, then the two sides side by side. */}
      <Columns weights={[3, 2]} gap={space.md} stretch>
        <View style={wide && { flex: 1 }}>
          <SectionLabel flush={!wide} right={<Text style={styles.count}>{playing.length} playing</Text>}>
            Who’s playing today
          </SectionLabel>
          {/* Straight on the page, so the chips stand out as chips. */}
          <View style={[{ gap: space.md }, wide && { flex: 1 }]}>
            <Text style={styles.hint}>Tap to leave someone out.</Text>
            <View style={styles.wrap}>
              {lastMatch && <Chip icon="refresh" label="Same as last match" onPress={sameAsLast} />}
              <Chip icon="close-circle-outline" label="Clear all" disabled={playing.length === 0} onPress={clearAll} />
            </View>
            <View style={styles.wrap}>
              {everyone.map((p) => (
                <Chip key={p.name} label={p.name} selected={!out.has(nameKey(p.name))} onPress={() => toggle(p.name)} />
              ))}
              {guests.map((g) => (
                <Chip key={`guest-${g}`} icon="close" tone="violet" selected label={`${g} · guest`} onPress={() => (setGuests((x) => x.filter((n) => n !== g)), fresh())} />
              ))}
            </View>
            <View style={styles.guestRow}>
              <TextInput
                value={guestDraft}
                onChangeText={setGuestDraft}
                onSubmitEditing={addGuest}
                placeholder="Add a guest"
                placeholderTextColor={colors.faint}
                style={styles.guestInput}
                maxLength={24}
                autoCapitalize="words"
                returnKeyType="done"
              />
              <Chip icon="person-add-outline" label="Add" disabled={!guestDraft.trim()} onPress={addGuest} />
            </View>
            <NameSuggestions value={guestDraft} taken={playing.map((p) => p.name)} onPick={setGuestDraft} />
          </View>
        </View>
        <View style={wide && { flex: 1 }}>
          <SectionLabel flush={wide} right={<Text style={styles.count}>{caps.length ? `${caps.length} of 2` : 'Optional'}</Text>}>
            Captains
          </SectionLabel>
          <View style={[{ gap: space.md }, wide && { flex: 1 }]}>
            <Text style={styles.hint}>Up to two, one per side.</Text>
            <View style={styles.wrap}>
              {playing.map((p) => {
                const at = caps.findIndex((c) => nameKey(c) === nameKey(p.name));
                return <Chip key={p.name} label={at >= 0 ? `${p.name} · ${names[at]}` : p.name} tone={at === 1 ? 'violet' : 'accent'} selected={at >= 0} onPress={() => toggleCaptain(p.name)} />;
              })}
            </View>
          </View>
        </View>
      </Columns>

      {split && lists && strength ? (
        <>
          <View>
            <SectionLabel sub={edited ? 'edited by you' : undefined}>Two even sides</SectionLabel>
            <Card style={styles.even}>
              <View style={styles.evenHead}>
                <View style={[styles.evenIcon, edited && uneven && { backgroundColor: colors.goldDim }]}>
                  <Icon name={edited && uneven ? 'warning-outline' : 'scale-outline'} size={20} color={edited && uneven ? colors.gold : colors.accentInk} />
                </View>
                <Text style={styles.evenUnit}>Total strength</Text>
              </View>
              <View style={styles.compareRow}>
                {[0, 1].map((i) => (
                  <View key={i} style={[styles.compareSide, i === 1 && { alignItems: 'flex-end' }]}>
                    <Text style={[styles.evenTitle, { color: inkOf(names[i], i) }]}>{strength[i].total.toFixed(1)}</Text>
                    <Text style={styles.compareName} numberOfLines={1}>
                      {names[i]}
                    </Text>
                  </View>
                ))}
              </View>
              <Tug
                edge={strength[0].total / (strength[0].total + strength[1].total || 1)}
                style={styles.tug}
                leftStyle={[styles.tugSide, { backgroundColor: tintOf(names[0], 0), borderTopLeftRadius: 5, borderBottomLeftRadius: 5 }]}
                rightStyle={[styles.tugSide, { backgroundColor: tintOf(names[1], 1), borderTopRightRadius: 5, borderBottomRightRadius: 5 }]}
              />
              <Text style={styles.hint}>
                {apart < 0.5
                  ? edited
                    ? 'Still as even as they come. '
                    : 'As even as they come. '
                  : edited
                    ? `${names[ahead]} are ${apart.toFixed(1)} stronger in total${uneven ? ': not quite even any more' : ''}. `
                    : `${names[ahead]} are ${apart.toFixed(1)} stronger in total, the closest these players split. `}
                {strength[0].keepers && strength[1].keepers ? 'A keeper each, ' : ''}
                {strength[0].bowlers} and {strength[1].bowlers} bowlers.
                {lists[0].length !== lists[1].length
                  ? ` ${lists[0].length > lists[1].length ? names[0] : names[1]} have ${Math.abs(lists[0].length - lists[1].length) === 1 ? 'a player' : `${Math.abs(lists[0].length - lists[1].length)} players`} more, so the other side gets the stronger players.`
                  : ''}
              </Text>
              {suggestion && (
                <View style={styles.suggest}>
                  <Text style={styles.suggestText}>
                    To even it up, {fixText(suggestion.fix, names)}: {suggestion.strength[0].total.toFixed(1)} v {suggestion.strength[1].total.toFixed(1)} in total
                    {suggestion.fix.kind === 'move' ? ', and the sides level in numbers' : ''}. The players you moved stay where you put them.
                  </Text>
                  <Button variant="ghost" icon="git-compare-outline" label="Even it up" onPress={evenUp} />
                </View>
              )}
            </Card>
          </View>
          <Text style={styles.footnote}>
            {pickedNow
              ? `${pickedNow} picked: tap a player in ${names[1 - sideOf(pickedNow)]} to swap them, or ${pickedNow} again to let go.`
              : 'Tap two players to swap them. ⇅ sends one across.'}
          </Text>
          <Columns tablet={2} gap={space.md}>
            {lists.map((_, i) => {
              const cap = captainOf(i);
              return (
                <SideCard
                  key={i}
                  fill={wide}
                  name={names[i]}
                  s={strength[i]}
                  i={i}
                  byTotal
                  captain={cap}
                  note={cap ? `led by ${cap}` : undefined}
                  tagged={tagged}
                  edit={{
                    other: names[1 - i],
                    picked: pickedNow,
                    onRename: (name) => setRenamed((r) => (i ? [r[0], name] : [name, r[1]])),
                    onPick: pick,
                    onMove: move,
                  }}
                />
              );
            })}
          </Columns>
          {/* The one thing to do, then everything else as a calm list under it. */}
          <View style={{ gap: space.md }}>
            {access.score && <Button icon="play" label="Start a match with these sides" onPress={() => start(current())} />}
            <Group
              rows={[
                <Action
                  key="shuffle"
                  icon="shuffle"
                  text="Shuffle"
                  label={edited ? 'Shuffle: start again from a new split' : 'Shuffle: another even split'}
                  onPress={() => {
                    setSeed((s) => s + 1);
                    fresh();
                    toast.show('Another even split', 'info');
                  }}
                />,
                <Action key="undo" icon="arrow-undo-outline" text="Undo my changes" label="Back to the suggestion" disabled={!edited} onPress={() => (fresh(), toast.show('Back to the suggestion', 'info'))} />,
                <Action key="share" icon="share-outline" text="Share picture" label="Share the line-up as a picture" onPress={() => share(current())} />,
                access.admin && <Action key="keep" icon="bookmark-outline" text="Save for later" label="Save this line-up for later, under Saved line-ups" onPress={keep} />,
                access.admin && (
                  <Action
                    key="replace"
                    icon="swap-horizontal"
                    text={saving ? 'Tap again to replace' : 'Replace usual sides'}
                    armed={saving}
                    label={saving ? `Tap again: ${names[0]} and ${names[1]} change` : `Make these the new ${names[0]} and ${names[1]}`}
                    onPress={() => {
                      if (saving) return save();
                      setSaving(true);
                      toast.show(`Tap again to make these the new ${names[0]} and ${names[1]}`, 'info');
                    }}
                  />
                ),
              ]}
            />
          </View>
          {access.admin && (
            <Text style={styles.footnote}>
              Save for later keeps this line-up under Saved line-ups and changes nothing else. Replace usual sides makes these
              the players of {names[0]} and {names[1]} for every match from now on.
            </Text>
          )}
        </>
      ) : (
        <Card>
          <Text style={styles.hint}>Pick at least two players.</Text>
        </Card>
      )}

      {lineups.length > 0 && (
        <View>
          <SectionLabel right={<Text style={styles.count}>{lineups.length}</Text>}>Saved line-ups</SectionLabel>
          <Columns tablet={2} laptop={desk ? 3 : 2} minItem={300} gap={space.md}>
            {lineups.map((l) => (
              <LineupCard
                key={l.id}
                fill={wide}
                l={l}
                table={table}
                onStart={() => start(l.sides)}
                onEdit={() => load(l)}
                onShare={() => share(l.sides)}
                onStartAllowed={access.score}
                onDelete={
                  access.admin
                    ? () => {
                        deleteLineup(l.id);
                        toast.show('Line-up deleted', 'info');
                      }
                    : undefined
                }
              />
            ))}
          </Columns>
        </View>
      )}
      {toast.element}
    </View>
  );
}

const TOOLS: { value: 'strength' | 'recommend'; label: string; line: string }[] = [
  { value: 'strength', label: 'Strength', line: 'Compare the two squads, player for player.' },
  { value: 'recommend', label: 'Recommend', line: 'Balanced sides for the next match, from whoever turns up.' },
];

/** Strength or Recommend: a segmented switch, and a grey line on what the picked one does. */
function ToolBar({ view, onChange, top }: { view: 'strength' | 'recommend'; onChange: (v: 'strength' | 'recommend') => void; top?: number }) {
  return (
    <View style={[styles.tools, top !== undefined && { marginTop: top }]}>
      <Segmented options={TOOLS.map(({ value, label }) => ({ value, label }))} value={view} onChange={onChange} />
      <Text style={styles.toolLine}>{TOOLS.find((t) => t.value === view)?.line}</Text>
    </View>
  );
}

/** The way into an auction: pick the two sides by bidding for players. A gold tile, for the club's big night. */
function AuctionEntry() {
  const { auctions } = useSquad();
  const last = auctions[0];
  return (
    <View style={styles.auction}>
      <View style={styles.auctionTop}>
        <View style={styles.auctionIcon}>
          <Icon name="gavel" size={22} color={colors.gold} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.auctionTitle}>Pick the sides by auction</Text>
          <Text style={styles.hint}>Captains bid. Sides build themselves.</Text>
        </View>
      </View>
      {last && (
        <PressableScale scaleTo={0.98} onPress={() => router.push({ pathname: '/auction/[id]', params: { id: last.id } })} accessibilityLabel="Open the last auction" style={styles.auctionLast}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.auctionLastKey}>Last auction</Text>
            <Text style={styles.auctionLastText} numberOfLines={1}>
              {last.sides[0].name} v {last.sides[1].name}
            </Text>
          </View>
          <Icon name="chevron-forward" size={16} color={colors.faint} />
        </PressableScale>
      )}
      <PressableScale scaleTo={0.96} onPress={() => router.push('/auction/new')} accessibilityLabel="Start an auction" style={styles.auctionBtn}>
        <Icon name="gavel" size={17} color={colors.onAccent} />
        <Text style={styles.auctionBtnText}>Start an auction</Text>
      </PressableScale>
    </View>
  );
}

export default function TeamsScreen() {
  const { matches, savedTeams } = useMatches();
  const { squad } = useSquad();
  const table = useMemo(() => strengths(matches, squad), [matches, squad]);
  const [view, setView] = useState<'strength' | 'recommend'>('strength');
  const layout = useLayout();
  const insets = useSafeAreaInsets();
  const edge = useFloodEdge(insets.top + (savedTeams.length ? 600 : 300));
  const scrollY = useRef(new Animated.Value(0)).current;
  // How the two usual sides compare, for the title: the page says it before you read a number.
  const { usual } = splitSides(
    savedTeams
      .filter((t) => t.players.length >= 2)
      .map((team) => ({ team, s: sideStrength(team.players.filter((p) => !p.common).map((p) => strengthOf(table, p.name))) })),
  );
  const [a, b] = usual;
  const standing = a && b ? headline([a.team.name, b.team.name], a.s, b.s) : a ? `${a.team.name} and who else?` : 'Fair sides for the next match';

  const body = (
    <>
      {/* On a phone the flood ends just above, and its gap stands in for the bar's own. */}
      <ToolBar view={view} onChange={setView} top={layout.wide ? undefined : AFTER_FLOOD} />
      {/* Both stay mounted: switching to Strength and back keeps the sides being worked on. */}
      <View style={view === 'strength' ? null : styles.hidden}>
        <StrengthView table={table} />
      </View>
      <View style={view === 'recommend' ? null : styles.hidden}>
        <RecommendView table={table} />
      </View>
      <AuctionEntry />
    </>
  );

  if (layout.wide)
    return (
      <Screen>
        <ScrollView contentContainerStyle={widePad(layout.gutter)} keyboardShouldPersistTaps="handled">
          <Page>
            <WideHead title="Teams" sub={a && b ? `${standing}. The two sides, how strong they are, and fair teams for the next match` : 'Strength and fair sides'} />
            <View style={{ gap: space.lg }}>
              <TeamDoors table={table} />
              {body}
            </View>
          </Page>
        </ScrollView>
      </Screen>
    );

  return (
    <Screen style={{ paddingTop: 0 }}>
      <Animated.ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.xl }]}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: Platform.OS !== 'web' })}
      >
        <Flood motif="stumps" tint={FIELD} height={edge.height} fade={edge.fade} />
        {/* The title and the two sides' cards sit on the colour; measured, so the flood fades out just under them. */}
        <FloodZone tint={FIELD} onLayout={edge.onLayout}>
          <BigTitle onTint title="Teams" sub={standing} style={styles.bigTitle} />
          <TeamDoors table={table} />
        </FloodZone>
        <View style={{ gap: space.lg }}>{body}</View>
      </Animated.ScrollView>
      <ScrollEdgeBar y={scrollY} from={60} title="Teams" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: 132 },
  bigTitle: { marginBottom: space.xl },
  hint: { color: colors.muted, fontSize: 15, ...font.regular, lineHeight: 20 },
  footnote: { color: colors.faint, fontSize: 13, ...font.regular, lineHeight: 18, paddingHorizontal: 4 },
  count: { color: colors.faint, fontSize: 15, ...font.semibold, ...type.num },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  hidden: { display: 'none' },

  // The two sides, each a card in its own colours on the page's flood.
  doors: { flexDirection: 'row', gap: space.md },
  door: {
    flex: 1,
    borderRadius: 28,
    padding: space.lg,
    gap: 6,
    overflow: 'hidden',
    minHeight: 300,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.28)',
    boxShadow: '0px 18px 40px rgba(0,0,0,0.28)',
  },
  doorWide: { padding: space.xl, minHeight: 360, gap: 10 },
  doorDisc: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  doorDiscWide: { width: 96, height: 96, borderRadius: 48 },
  doorName: { minHeight: 46, color: '#FFFFFF', fontSize: 20, lineHeight: 23, ...font.heavy, letterSpacing: -0.4 },
  doorPowerRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: space.xs },
  doorPower: { color: '#FFFFFF', fontSize: 60, lineHeight: 62, ...font.heavy, letterSpacing: -2.4, ...type.num },
  doorOf: { color: 'rgba(255,255,255,0.6)', fontSize: 17, ...font.bold, marginBottom: 8, marginLeft: 2 },
  doorKey: { color: 'rgba(255,255,255,0.8)', fontSize: 13, ...font.semibold, marginTop: -4 },
  doorRecord: { color: '#FFFFFF', fontSize: 13, ...font.semibold, ...type.num, marginTop: space.xs },
  doorCups: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  doorCupsText: { color: '#FFFFFF', fontSize: 13, ...font.semibold },
  doorGo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: 20, marginTop: 'auto' },
  doorGoText: { color: '#FFFFFF', fontSize: 15, ...font.semibold },
  pills: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: space.xs, marginBottom: space.sm },
  pill: { alignItems: 'center', justifyContent: 'center' },
  pillText: { ...font.heavy, ...type.num },

  tools: { gap: space.sm, marginTop: space.sm },
  toolLine: { color: colors.muted, fontSize: 13, ...font.regular, textAlign: 'center' },

  compare: { gap: space.md, borderRadius: 24 },
  compareRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  compareHint: { color: colors.faint, fontSize: 13, ...font.regular },
  tug: { height: 10 },
  tugSide: { height: 10 },
  compareSide: { flex: 1, minWidth: 0 },
  comparePower: { ...font.heavy, fontSize: 52, lineHeight: 56, letterSpacing: -2, ...type.num },
  compareName: { color: colors.muted, fontSize: 15, ...font.semibold },
  verdict: { color: colors.text, fontSize: 22, lineHeight: 27, ...font.heavy, letterSpacing: -0.4 },

  // A side as a grouped list: its head, its numbers in an inset panel, its players under hairlines.
  sideCard: { padding: 0, overflow: 'hidden', borderRadius: 24 },
  sideStripe: { height: 4 },
  sideHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, paddingBottom: space.md },
  sideLink: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', maxWidth: '100%' },
  sideName: { color: colors.text, fontSize: 20, lineHeight: 25, ...font.bold, letterSpacing: -0.3 },
  sideNameInput: { padding: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderHi },
  sideMeta: { color: colors.muted, fontSize: 13, ...font.regular, marginTop: 2 },
  power: { ...font.heavy, fontSize: 34, lineHeight: 38, letterSpacing: -1.2, ...type.num },
  powerOf: { fontSize: 15, color: colors.faint, letterSpacing: 0 },
  results: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.md },
  facts: { flexDirection: 'row', marginHorizontal: space.lg, marginBottom: space.sm, paddingVertical: space.md, borderRadius: radius.lg, backgroundColor: colors.inset },
  fact: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 2 },
  factValue: { color: colors.text, fontSize: 17, ...font.bold, ...type.num },
  factKey: { color: colors.muted, fontSize: 12, ...font.regular },
  player: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, minHeight: 64 },
  picked: { backgroundColor: colors.accentDim },
  pickArea: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  move: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.inset, alignItems: 'center', justifyContent: 'center' },
  playerName: { color: colors.text, fontSize: 17, ...font.semibold },
  playerSub: { color: colors.muted, fontSize: 13, ...font.regular, marginTop: 2 },
  playerPower: { minWidth: 34, textAlign: 'right', color: colors.text, fontSize: 17, ...font.bold, ...type.num },
  mark: { color: colors.accentInk, fontSize: 12, ...font.bold },
  markDim: { color: colors.faint, fontSize: 12, ...font.semibold },
  subRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 3 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 8, height: 22, borderRadius: radius.pill, backgroundColor: colors.goldDim },
  tagText: { color: colors.gold, fontSize: 12, ...font.semibold },
  hair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: space.lg + 40 + space.md },

  fold: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface },
  foldIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accentDim, alignItems: 'center', justifyContent: 'center' },
  foldText: { flex: 1, color: colors.text, fontSize: 17, ...font.semibold },
  foldCount: { color: colors.faint, fontSize: 17, ...font.regular, ...type.num },

  group: { backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden' },
  action: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg },
  actionIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accentDim, alignItems: 'center', justifyContent: 'center' },
  actionText: { flex: 1, color: colors.text, fontSize: 17, ...font.regular },

  suggest: { gap: space.md, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  suggestText: { color: colors.text, fontSize: 15, ...font.semibold, lineHeight: 20 },
  even: { gap: space.md, borderRadius: 24 },
  evenHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  evenIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accentDim, alignItems: 'center', justifyContent: 'center' },
  evenTitle: { fontSize: 52, lineHeight: 56, ...font.heavy, letterSpacing: -2, ...type.num },
  evenUnit: { color: colors.muted, fontSize: 15, ...font.semibold },

  guestRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  guestInput: { flex: 1, minWidth: 0, height: 44, paddingHorizontal: space.lg, borderRadius: radius.pill, backgroundColor: colors.surface, color: colors.text, fontSize: 17, ...font.regular },
  lineupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  lineupTitle: { flex: 1, color: colors.text, fontSize: 17, ...font.semibold },
  lineupSide: { gap: 2 },
  lineupSideName: { fontSize: 15, ...font.bold },
  lineupTotal: { ...type.num },

  auction: { gap: space.md, padding: space.lg, borderRadius: 24, backgroundColor: colors.goldDim, marginTop: space.lg },
  auctionTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  auctionIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.goldDim, alignItems: 'center', justifyContent: 'center' },
  auctionTitle: { color: colors.text, fontSize: 20, lineHeight: 25, ...font.bold, marginBottom: 2 },
  auctionLast: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, paddingHorizontal: space.lg, borderRadius: radius.lg, backgroundColor: colors.surface },
  auctionLastKey: { color: colors.muted, fontSize: 13, ...font.regular },
  auctionLastText: { color: colors.text, fontSize: 17, ...font.semibold },
  auctionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: radius.pill, backgroundColor: colors.accent },
  auctionBtnText: { color: colors.onAccent, fontSize: 17, ...font.semibold },
});
