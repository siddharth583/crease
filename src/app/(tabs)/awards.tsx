import { Icon } from '../../components/Icon.tsx';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Animated, Platform, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerAvatar } from '../../components/Avatar.tsx';
import { AFTER_FLOOD, Flood, Glass, ScrollEdgeBar, useFloodEdge, FloodZone, HeroCard } from '../../components/Glass.tsx';
import { Columns, Page, useLayout } from '../../components/layout.tsx';
import { BigTitle, Card, FadeIn, inYear, matchYears, MetaPill, PressableScale, Screen, SectionLabel, StatRow, type IconName } from '../../components/ui.tsx';
import { Rise } from '../../components/motion.tsx';
import { BrassIcon } from '../../components/HonoursBoard.tsx';
import { StatsNav } from '../../components/StatsNav.tsx';
import { seasonAwards, type Award } from '../../engine/awards.ts';
import { useMatches } from '../../store/matches.tsx';
import { useSquad } from '../../store/squad.ts';
import { colors, font, radius, space, type, GOLD_FLOOD } from '../../theme.ts';
import { TeamCrest } from '../../components/TeamCrest.tsx';
import { careerStats, type Career } from '../../engine/stats.ts';

// The trophy cabinet: the Player of the Season on a flood of gold with their rating giant, then every cap and trophy
// as a tile, the winner's figure big in gold.

const openPlayer = (key: string) => () => router.push({ pathname: '/player/[key]', params: { key } });

/** A deep brass, for the flood behind the Player of the Season: deep enough for white type. */

/** A filter chip on the flood: glass when off, white when picked, with how many it holds. */
function TintChip({ label, count, on, onPress }: { label: string; count?: number; on: boolean; onPress: () => void }) {
  return (
    <PressableScale
      accessibilityLabel={count !== undefined ? `${label}, ${count}` : label}
      accessibilityState={{ selected: on }}
      scaleTo={0.92}
      hitSlop={4}
      onPress={onPress}
      style={[styles.tintChip, on && styles.tintChipOn]}
    >
      <Text style={[styles.tintChipText, on && { color: '#000000' }]}>{label}</Text>
      {count !== undefined && <Text style={[styles.tintChipCount, on && { color: 'rgba(0,0,0,0.5)' }]}>{count}</Text>}
    </PressableScale>
  );
}

/** "average rating over 12 matches" → "Average rating over 12 matches". */
const sentence = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** The Player of the Season straight on the gold flood: their face in a glass disc, the rating giant, the season under. */
function Headline({ award, career, wide }: { award: Award; career?: Career; wide?: boolean }) {
  const w = award.winners[0]!;
  return (
    <View style={styles.hero}>
      <PressableScale scaleTo={0.985} onPress={openPlayer(w.key)} accessibilityLabel={`${award.title}: ${w.name}, ${w.value} out of 10, ${w.sub}`} style={styles.heroBody}>
        <View style={styles.pills}>
          <MetaPill onTint icon="trophy" label={award.title} />
          <MetaPill onTint icon="star" label={award.blurb} />
        </View>
        <View style={styles.who}>
          <View>
            <Glass tone="onColor" style={styles.disc}>
              <PlayerAvatar name={w.name} size={84} />
            </Glass>
            <View style={styles.crown}>
              <Icon name="crown" size={15} color={colors.gold} />
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text style={styles.heroName} numberOfLines={2}>
              {w.name}
            </Text>
            <View style={styles.heroTeam}>
              <TeamCrest name={w.team} size={18} />
              <Text style={styles.heroTeamText} numberOfLines={1}>
                {w.team}
              </Text>
            </View>
          </View>
        </View>
        <View>
          <View style={styles.scoreRow}>
            <Text style={[styles.heroValue, wide && { fontSize: 128, lineHeight: 132 }]}>{w.value}</Text>
            <Text style={styles.heroUnit}>/ 10</Text>
          </View>
          <Text style={styles.heroLine}>{sentence(w.sub)}</Text>
        </View>
        {career && (
          <HeroCard style={styles.heroGlass}>
            <StatRow
              size={22}
              items={[
                { value: String(career.batting.runs), label: 'Runs' },
                { value: String(career.bowling.wickets), label: 'Wickets' },
                { value: String(career.fielding.catches), label: 'Catches' },
                { value: String(career.history.filter((h) => h.won === true).length), label: 'Won' },
              ]}
            />
          </HeroCard>
        )}
      </PressableScale>
    </View>
  );
}

/** The runners-up to the Player of the Season: a calm list on the page, under the flood. */
function RunnersUp({ award }: { award: Award }) {
  return (
    <>
      {award.winners.length > 1 && (
        <View style={styles.nextGroup}>
          {award.winners.slice(1).map((x, i) => (
            <PressableScale key={x.key} scaleTo={0.98} onPress={openPlayer(x.key)} style={[styles.nextRow, i > 0 && styles.nextRule]} accessibilityLabel={`${i + 2}. ${x.name}, ${x.value}`}>
              <Text style={styles.nextRank}>{i + 2}</Text>
              <PlayerAvatar name={x.name} size={36} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.nextName} numberOfLines={1}>
                  {x.name}
                </Text>
                <Text style={styles.nextSub} numberOfLines={1}>
                  {x.team}
                </Text>
              </View>
              <Text style={styles.nextValue}>{x.value}</Text>
            </PressableScale>
          ))}
        </View>
      )}
    </>
  );
}

/**
 * One trophy as a bento tile: its brass icon and name small, the winner's figure big in gold, who won it and why, and
 * the runners-up under. `big` lays the winner out in a row with the figure at the right (the first tile, full width).
 */
function AwardTile({ award, big, style }: { award: Award; big?: boolean; style?: StyleProp<ViewStyle> }) {
  const [w, ...rest] = award.winners;
  if (!w) return null;
  return (
    <View style={[styles.tile, big && styles.tileBig, style]}>
      <View style={styles.tileHead}>
        <BrassIcon name={award.icon as IconName} size={big ? 34 : 28} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.tileTitle} numberOfLines={2}>
            {award.title}
          </Text>
          <Text style={styles.tileBlurb} numberOfLines={2}>
            {award.blurb}
          </Text>
        </View>
      </View>
      <PressableScale scaleTo={0.98} onPress={openPlayer(w.key)} style={[styles.champ, big && styles.champBig]} accessibilityLabel={`${award.title}: ${w.name}, ${w.value}`}>
        <Text style={[styles.champValue, big && styles.champValueBig]} numberOfLines={1} adjustsFontSizeToFit>
          {w.value}
        </Text>
        <View style={[styles.champWho, big && { flex: 1 }]}>
          <PlayerAvatar name={w.name} size={big ? 44 : 32} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.champName, big && { fontSize: 17 }]} numberOfLines={1}>
              {w.name}
            </Text>
            <Text style={styles.champTeam} numberOfLines={1}>
              {w.team}
            </Text>
          </View>
        </View>
      </PressableScale>
      <Text style={styles.why} numberOfLines={2}>
        {sentence(w.sub)}
      </Text>
      {rest.length > 0 && (
        <View style={styles.rest}>
          {rest.map((x, i) => (
            <PressableScale key={x.key} scaleTo={0.98} onPress={openPlayer(x.key)} style={[styles.row, i > 0 && styles.rowRule]} accessibilityLabel={`${i + 2}. ${x.name}, ${x.value}`}>
              <Text style={styles.rowRank}>{i + 2}</Text>
              <Text style={styles.rowName} numberOfLines={1}>
                {x.name}
              </Text>
              <Text style={styles.rowValue}>{x.value}</Text>
            </PressableScale>
          ))}
        </View>
      )}
    </View>
  );
}

function Trophies({ cards }: { cards: Award[] }) {
  const { wide } = useLayout();
  if (wide)
    return (
      <Columns tablet={2} laptop={3} gap={space.md}>
        {cards.map((a, i) => (
          <Rise key={a.id} index={i} step={70} style={{ flex: 1 }}>
            <AwardTile award={a} style={{ flex: 1 }} />
          </Rise>
        ))}
      </Columns>
    );
  // A phone's bento: the first trophy full width with the winner in a row, the rest in pairs.
  const [first, ...others] = cards;
  const pairs: Award[][] = [];
  others.forEach((a, i) => (pairs[Math.floor(i / 2)] ??= []).push(a));
  return (
    <View style={{ gap: space.sm }}>
      {first && (
        <Rise index={0}>
          <AwardTile award={first} big />
        </Rise>
      )}
      {pairs.map((p, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'stretch' }}>
          {p.map((a, i) => (
            <Rise key={a.id} index={r * 2 + i + 1} style={{ flex: 1, minWidth: 0 }}>
              <AwardTile award={a} style={{ flex: 1 }} />
            </Rise>
          ))}
          {p.length === 1 && <View style={{ flex: 1 }} />}
        </View>
      ))}
    </View>
  );
}

export default function Awards() {
  const insets = useSafeAreaInsets();
  const edge = useFloodEdge(insets.top + 420);
  const { matches: every } = useMatches();
  const { squad } = useSquad();
  const layout = useLayout();
  const { wide } = layout;
  const years = useMemo(() => matchYears(every), [every]);
  const [year, setYear] = useState<number | null>(null);
  const awards = useMemo(() => seasonAwards(inYear(every, year)), [every, year, squad]);
  const careers = useMemo(() => careerStats(inYear(every, year)), [every, year, squad]);
  const headline = awards.find((a) => a.id === 'mvp');
  const cards = awards.filter((a) => a.id !== 'mvp');
  const title = year === null ? 'Season awards' : `${year} awards`;
  const mvp = headline?.winners[0];
  const standing = mvp ? `${mvp.name} is ${headline.title}` : awards.length ? `${cards.length} trophies handed out` : 'The caps and trophies of the season';
  const scrollY = useRef(new Animated.Value(0)).current;

  const runnersUp = Boolean(headline && headline.winners.length > 1);
  const body = awards.length ? (
    <>
      {headline && runnersUp && (
        <FadeIn key={`r${year}`}>
          <RunnersUp award={headline} />
        </FadeIn>
      )}
      {cards.length > 0 && (
        <SectionLabel flush={!runnersUp} sub={`${cards.length} ${cards.length === 1 ? 'award' : 'awards'}`}>
          Trophy cabinet
        </SectionLabel>
      )}
      <Trophies key={`t${year}`} cards={cards} />
    </>
  ) : (
    <Card>
      <Text style={styles.empty}>Awards come with matches.</Text>
    </Card>
  );

  return (
    <Screen style={{ paddingTop: 0 }}>
      <Animated.ScrollView
        contentContainerStyle={{ paddingHorizontal: wide ? layout.gutter : space.lg, paddingTop: insets.top + (wide ? space.xl : space.sm), paddingBottom: insets.bottom + 130 }}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: Platform.OS !== 'web' })}
      >
        <Flood motif="rays" tint={GOLD_FLOOD} height={edge.height} fade={edge.fade} />
        {/* The title, the seasons and the Player of the Season sit on the gold; measured, so the flood fades out just
            under them and the runners-up and the trophies start on the page. */}
        <FloodZone tint={GOLD_FLOOD} onLayout={edge.onLayout}>
          <Page>
            <View style={[styles.head, !headline && { marginBottom: 0 }]}>
              <View style={wide ? { maxWidth: 420 } : null}>
                <StatsNav onTint />
              </View>
              <BigTitle onTint title={title} sub={standing} />
              {years.length > 1 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={!wide && styles.chipScroll} contentContainerStyle={[styles.chipRow, wide && { paddingHorizontal: 0 }]} accessibilityLabel="Pick a season">
                  <TintChip label="Every season" count={every.length} on={year === null} onPress={() => setYear(null)} />
                  {years.map((y) => (
                    <TintChip key={y} label={String(y)} count={inYear(every, y).length} on={year === y} onPress={() => setYear(y)} />
                  ))}
                </ScrollView>
              )}
            </View>
            {headline && (
              <FadeIn key={`h${year}`}>
                <Headline award={headline} wide={wide} career={careers.find((c) => c.key === headline.winners[0]?.key)} />
              </FadeIn>
            )}
          </Page>
        </FloodZone>
        <Page style={{ marginTop: AFTER_FLOOD }}>{body}</Page>
      </Animated.ScrollView>
      {!wide && <ScrollEdgeBar y={scrollY} from={120} title={title} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.xl, marginBottom: space.xl },
  chipScroll: { marginHorizontal: -space.lg, flexGrow: 0 },
  chipRow: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: 4 },
  tintChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)' },
  tintChipOn: { backgroundColor: '#FFFFFF' },
  tintChipText: { color: '#FFFFFF', fontSize: 15, ...font.semibold },
  tintChipCount: { color: 'rgba(255,255,255,0.7)', fontSize: 13, ...font.semibold, ...type.num },
  empty: { color: colors.muted, fontSize: 15, ...font.regular, lineHeight: 20 },

  hero: { gap: space.lg },
  heroBody: { gap: space.xl },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  disc: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center' },
  crown: { position: 'absolute', right: 0, top: 0, width: 30, height: 30, borderRadius: 15, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  heroName: { color: '#FFFFFF', fontSize: 30, lineHeight: 34, ...font.heavy, letterSpacing: -0.8 },
  heroTeam: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroTeamText: { color: 'rgba(255,255,255,0.8)', fontSize: 15, ...font.semibold, flexShrink: 1 },
  scoreRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  heroValue: { color: '#FFFFFF', fontSize: 112, lineHeight: 116, ...font.heavy, letterSpacing: -4.5, ...type.num },
  heroUnit: { color: 'rgba(255,255,255,0.65)', fontSize: 28, lineHeight: 56, ...font.heavy, letterSpacing: -0.6 },
  heroLine: { color: 'rgba(255,255,255,0.85)', fontSize: 15, ...font.semibold, marginTop: -4 },
  heroGlass: { borderRadius: 22, padding: space.lg },
  // The runners-up: a calm grouped list off the flood, so it reads the same in light and dark.
  nextGroup: { backgroundColor: colors.surface, borderRadius: 22, paddingHorizontal: space.lg },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60 },
  nextRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  nextRank: { width: 18, color: colors.faint, fontSize: 15, ...font.semibold, ...type.num },
  nextName: { color: colors.text, fontSize: 17, ...font.semibold },
  nextSub: { color: colors.muted, fontSize: 13, ...font.regular },
  nextValue: { color: colors.text, fontSize: 22, ...font.bold, ...type.num },

  tile: { backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: space.sm },
  tileBig: { backgroundColor: colors.goldDim },
  tileHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  tileTitle: { color: colors.text, fontSize: 15, lineHeight: 19, ...font.semibold },
  tileBlurb: { color: colors.faint, fontSize: 12, lineHeight: 16, ...font.regular, marginTop: 1 },
  champ: { gap: space.sm },
  champBig: { flexDirection: 'row-reverse', alignItems: 'center', gap: space.md },
  champValue: { color: colors.gold, fontSize: 44, lineHeight: 50, ...font.heavy, letterSpacing: -1.6, ...type.num },
  champValueBig: { fontSize: 60, lineHeight: 66, letterSpacing: -2.4 },
  champWho: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  champName: { color: colors.text, fontSize: 15, ...font.semibold },
  champTeam: { color: colors.muted, fontSize: 13, ...font.regular },
  why: { color: colors.faint, fontSize: 13, lineHeight: 18, ...font.regular },
  rest: { marginTop: 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 40 },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowRank: { width: 14, color: colors.faint, fontSize: 13, ...font.semibold, ...type.num },
  rowName: { flex: 1, color: colors.text, fontSize: 13, ...font.medium },
  rowValue: { color: colors.muted, fontSize: 15, ...font.bold, ...type.num },
});
