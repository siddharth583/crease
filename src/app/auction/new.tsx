import { Icon } from '../../components/Icon.tsx';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BigTitle, Button, Card, Chip, IconButton, PressableScale, Screen, SectionLabel, Segmented, tap, WideHead } from '../../components/ui.tsx';
import { NameSuggestions } from '../../components/NameSuggestions.tsx';
import { Columns, Page, useLayout } from '../../components/layout.tsx';
import { auctionState, DEFAULT_BASES, money, moneyShort, newAuction, reserveFor, type AuctionSettings } from '../../engine/auction.ts';
import { CATEGORIES, CATEGORY_LABEL, CATEGORY_NAME, categoryOf, overall, type Category, type SquadPlayer } from '../../engine/squad.ts';
import { ratedSquad } from '../../engine/ratings.ts';
import { isPlaceholder } from '../../engine/stats.ts';
import { newId, useMatches } from '../../store/matches.tsx';
import { useSquad } from '../../store/squad.ts';
import { LinearGradient } from 'expo-linear-gradient';
import { Glass } from '../../components/Glass.tsx';
import { CountUp, Rise } from '../../components/motion.tsx';
import { TeamCrest } from '../../components/TeamCrest.tsx';
import { colors, edge, font, radius, space, type } from '../../theme.ts';

const first = (name: string) => name.trim().split(/\s+/)[0];
const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** One category's base price, a thousand at a time. */
function BaseRow({ category, count, value, max, onChange }: { category: Category; count: number; value: number; max: number; onChange: (v: number) => void }) {
  return (
    <View style={styles.baseRow}>
      <View style={styles.catTag}>
        <Text style={styles.catTagText}>{CATEGORY_LABEL[category]}</Text>
      </View>
      <Text style={styles.baseCount} numberOfLines={1} accessibilityLabel={`${count} ${count === 1 ? 'player' : 'players'}`}>
        ×{count}
      </Text>
      <IconButton icon="remove" label={`Lower the ${CATEGORY_NAME[category]} base price`} disabled={value <= 1_000} onPress={() => onChange(value - 1_000)} />
      <Text style={styles.baseValue}>{money(value)}</Text>
      <IconButton icon="add" label={`Raise the ${CATEGORY_NAME[category]} base price`} disabled={value + 1_000 > max} onPress={() => onChange(value + 1_000)} />
    </View>
  );
}

/** Pick one of the day's players as a captain. */
function CaptainPicker({ label, players, value, other, onChange }: { label: string; players: SquadPlayer[]; value: string | null; other: string | null; onChange: (id: string) => void }) {
  return (
    <View style={{ gap: space.sm }}>
      <Text style={styles.question}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {players
          .filter((p) => p.id !== other)
          .map((p) => (
            <Chip key={p.id} icon="ribbon-outline" label={p.name} selected={p.id === value} onPress={() => onChange(p.id)} />
          ))}
      </ScrollView>
    </View>
  );
}

export default function NewAuction() {
  const insets = useSafeAreaInsets();
  const { squad: kept, auctions, saveAuction } = useSquad();
  const { matches } = useMatches();
  // The stars from their matches, unless set by hand: what the auction prices players by.
  const squad = useMemo(() => ratedSquad(matches, kept), [matches, kept]);
  const best = [...squad].sort((a, b) => overall(b) - overall(a));
  const [guests, setGuests] = useState<SquadPlayer[]>([]);
  const [playing, setPlaying] = useState<Set<string>>(() => new Set(squad.map((p) => p.id)));
  const [guest, setGuest] = useState('');
  const [captains, setCaptains] = useState<[string | null, string | null]>([best[0]?.id ?? null, best[1]?.id ?? null]);
  const [names, setNames] = useState<[string, string]>(['', '']);
  const [purse, setPurse] = useState<'50000' | '100000' | '200000'>('100000');
  const [bases, setBases] = useState<Record<Category, number>>(DEFAULT_BASES);
  const [step, setStep] = useState<'500' | '1000' | '2000' | '5000'>('1000');

  const everyone = [...squad, ...guests];
  const today = everyone.filter((p) => playing.has(p.id));
  const capOf = (i: 0 | 1) => everyone.find((p) => p.id === captains[i]) ?? null;
  const teamName = (i: 0 | 1) => names[i].trim() || (capOf(i) ? `Team ${first(capOf(i)!.name)}` : i ? 'Team B' : 'Team A');
  const perSide = Math.ceil(today.length / 2);
  const settings: AuctionSettings = { purse: Number(purse), base: Math.min(...Object.values(bases)), step: Number(step), bases };
  const auctioned = today.filter((p) => p.id !== captains[0] && p.id !== captains[1]);
  const inCategory = (c: Category) => auctioned.filter((p) => categoryOf(p) === c).length;
  // Every captain has to be able to fill their side at the cheapest base prices.
  const needed = reserveFor(settings, auctioned, perSide - 1);
  const affordable = needed <= settings.purse;
  const ready = today.length >= 4 && captains[0] && captains[1] && playing.has(captains[0]) && playing.has(captains[1]) && affordable;

  const toggle = (id: string) => {
    const next = new Set(playing);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPlaying(next);
    setCaptains(([a, b]) => [a && next.has(a) ? a : null, b && next.has(b) ? b : null]);
  };
  /** Nobody playing: a clean start to tap today's players in. */
  const clearAll = () => {
    setPlaying(new Set());
    setCaptains([null, null]);
  };
  /**
   * Whoever played the newest match with named players (one set up with blanks doesn't count): the squad players among
   * them (anyone else can be added as a guest).
   */
  const lastMatch = useMemo(
    () => [...matches].sort((a, b) => b.createdAt - a.createdAt).find((m) => m.teams.some((t) => t.players.some((p) => p.name.trim() && !isPlaceholder(p.name)))),
    [matches],
  );
  const sameAsLast = () => {
    if (!lastMatch) return;
    const names = new Set(lastMatch.teams.flatMap((t) => t.players.map((p) => p.name.trim().toLowerCase())));
    const next = new Set(everyone.filter((p) => names.has(p.name.trim().toLowerCase())).map((p) => p.id));
    setPlaying(next);
    setCaptains(([a, b]) => [a && next.has(a) ? a : null, b && next.has(b) ? b : null]);
  };
  const addGuest = () => {
    const n = guest.trim();
    if (!n) return;
    const p: SquadPlayer = { id: newId(), name: n, role: 'ar', bat: 2, bowl: 2, field: 2, category: 'other' };
    setGuests([...guests, p]);
    setPlaying(new Set([...playing, p.id]));
    setGuest('');
  };
  const layout = useLayout();
  const { wide } = layout;
  const start = () => {
    if (!ready) return;
    const a = newAuction(newId(), today, [
      { name: teamName(0), captain: captains[0]! },
      { name: teamName(1), captain: captains[1]! },
    ], settings);
    saveAuction(a);
    tap('success');
    router.replace({ pathname: '/auction/[id]', params: { id: a.id } });
  };

  const startButton = (
    <Button
      style={wide ? styles.startWide : undefined}
      label={today.length < 4 ? 'Pick at least 4 players' : !captains[0] || !captains[1] ? 'Pick two captains' : 'Start the auction'}
      icon="hammer"
      disabled={!ready}
      onPress={start}
    />
  );
  const purseLabel = ({ '50000': '₹50,000', '100000': '₹1 lakh', '200000': '₹2 lakh' } as Record<string, string>)[purse] ?? money(settings.purse);
  const lead = `Two captains, a wallet of ${purseLabel} each. Players come up one at a time and go to the highest bid.`;
  return (
    <Screen>
      {wide ? (
        // Back, the title and the squad on one line, as on every other page.
        <View style={{ paddingHorizontal: layout.gutter, paddingTop: space.lg }}>
          <Page>
            <WideHead
              title="The auction"
              sub={lead}
              onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              right={<IconButton icon="people-outline" label="Edit the squad" onPress={() => router.push('/squad')} />}
            />
          </Page>
        </View>
      ) : (
        <View style={styles.header}>
          <IconButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          <IconButton icon="people-outline" label="Edit the squad" onPress={() => router.push('/squad')} />
        </View>
      )}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: wide ? layout.gutter : space.lg, paddingTop: 0, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
          <Page>
          {!wide && (
            <>
              <BigTitle title="The auction" sub="Two captains, one wallet each" />
              <Text style={styles.lead}>{lead}</Text>
            </>
          )}

          <Rise>
            <View style={styles.hero}>
              {/* The auction room in gold: the gavel's colour, white type on it. */}
              <LinearGradient pointerEvents="none" colors={['#F0A81E', '#B4510C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
              <Text style={styles.heroKicker}>Live auction · {today.length} players</Text>
              <View style={styles.heroRow}>
                <View style={styles.heroSide}>
                  <Glass tone="onColor" style={styles.heroDisc}>
                    <TeamCrest name={teamName(0)} size={52} />
                  </Glass>
                  <Text style={styles.heroName} numberOfLines={1}>{teamName(0)}</Text>
                </View>
                <View style={styles.heroMid}>
                  <Icon name="hammer" size={22} color="#FFFFFF" />
                  <CountUp value={settings.purse} format={moneyShort} duration={500} style={styles.heroPurse} />
                  <Text style={styles.heroSub}>each</Text>
                </View>
                <View style={styles.heroSide}>
                  <Glass tone="onColor" style={styles.heroDisc}>
                    <TeamCrest name={teamName(1)} size={52} />
                  </Glass>
                  <Text style={styles.heroName} numberOfLines={1}>{teamName(1)}</Text>
                </View>
              </View>
            </View>
          </Rise>
          {/* A tablet or laptop: who's playing on the left, the captains and the wallet beside it. */}
          <Columns weights={[3, 2]} gap={wide ? space.lg : 0}>
          <View>

          {auctions.length > 0 && (
            <>
              <SectionLabel>Recent auctions</SectionLabel>
              <View style={{ gap: space.sm }}>
                {auctions.slice(0, 3).map((a) => {
                  const s = auctionState(a);
                  return (
                    <PressableScale key={a.id} scaleTo={0.98} onPress={() => router.push({ pathname: '/auction/[id]', params: { id: a.id } })} style={styles.past}>
                      <Icon name="hammer-outline" size={18} color={colors.accentInk} />
                      <Text style={styles.pastText} numberOfLines={1}>
                        <Text style={styles.pastStrong}>{a.sides[0].name}</Text> vs <Text style={styles.pastStrong}>{a.sides[1].name}</Text>
                      </Text>
                      <Text style={styles.pastMeta}>{s.done ? day(a.createdAt) : 'In progress'}</Text>
                    </PressableScale>
                  );
                })}
              </View>
            </>
          )}

          <SectionLabel right={<Text style={styles.count}>{today.length} playing · {perSide} a side</Text>}>Playing today</SectionLabel>
          <Card style={{ gap: space.md }}>
            <View style={styles.chips}>
              {lastMatch && <Chip icon="refresh" label="Same as last match" onPress={sameAsLast} />}
              <Chip icon="close-circle-outline" label="Clear all" disabled={playing.size === 0} onPress={clearAll} />
            </View>
            <View style={styles.chips}>
              {everyone.map((p) => (
                <Chip key={p.id} label={p.name} selected={playing.has(p.id)} onPress={() => toggle(p.id)} />
              ))}
            </View>
            <View style={styles.guestRow}>
              <TextInput
                value={guest}
                onChangeText={setGuest}
                onSubmitEditing={addGuest}
                placeholder="Add a guest for today"
                placeholderTextColor={colors.faint}
                style={[styles.input, { flex: 1 }]}
                maxLength={24}
                autoCapitalize="words"
                returnKeyType="done"
              />
              <IconButton icon="add" label="Add guest" active={Boolean(guest.trim())} disabled={!guest.trim()} onPress={addGuest} />
            </View>
            <NameSuggestions value={guest} taken={everyone.map((p) => p.name)} onPick={setGuest} />
          </Card>
          </View>

          <View>

          <SectionLabel>Captains</SectionLabel>
          <Card style={{ gap: space.lg }}>
            {([0, 1] as const).map((i) => (
              <View key={i} style={{ gap: space.sm }}>
                <CaptainPicker
                  label={i ? 'Second captain' : 'First captain'}
                  players={today}
                  value={captains[i]}
                  other={captains[1 - i]}
                  onChange={(id) => setCaptains(i ? [captains[0], id] : [id, captains[1]])}
                />
                <TextInput
                  value={names[i]}
                  onChangeText={(v) => setNames(i ? [names[0], v] : [v, names[1]])}
                  placeholder={`Team name: ${teamName(i)}`}
                  placeholderTextColor={colors.faint}
                  style={styles.input}
                  maxLength={28}
                  autoCapitalize="words"
                />
              </View>
            ))}
            <Text style={styles.help}>Captains lead their side for free and aren’t auctioned.</Text>
          </Card>

          <SectionLabel>Wallet</SectionLabel>
          <Card style={{ gap: space.md }}>
            <Text style={styles.question}>Wallet for each captain</Text>
            <Segmented
              value={purse}
              onChange={setPurse}
              options={[
                { value: '50000', label: '₹50,000' },
                { value: '100000', label: '₹1 lakh' },
                { value: '200000', label: '₹2 lakh' },
              ]}
            />
            <Text style={styles.question}>Base price by category</Text>
            <View style={styles.bases}>
              {CATEGORIES.map((c) => (
                <BaseRow key={c} category={c} count={inCategory(c)} value={bases[c]} max={settings.purse} onChange={(v) => setBases({ ...bases, [c]: v })} />
              ))}
            </View>
            <Text style={styles.help}>Categories set the opening bid.</Text>
            <Text style={styles.question}>Each bid adds</Text>
            <Segmented value={step} onChange={setStep} options={(['500', '1000', '2000', '5000'] as const).map((v) => ({ value: v, label: `+${moneyShort(Number(v))}` }))} />
            <Text style={[styles.help, !affordable && { color: colors.danger }]}>
              {affordable
                ? `Each side buys ${perSide - 1} players. A captain always keeps enough back to fill the rest of their side at the cheapest base prices left.`
                : `Filling a side costs at least ${money(needed)}, more than the ${money(settings.purse)} wallet. Raise the wallet or lower some base prices.`}
            </Text>
          </Card>
          </View>
          </Columns>
          </Page>
        </ScrollView>
      </KeyboardAvoidingView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }, wide && { paddingHorizontal: layout.gutter }]}>
        {wide ? (
          // As on New match: what's about to happen on the left, the start at the right.
          <Page style={styles.footWide}>
            <Text style={styles.footSummary} numberOfLines={1}>
              <Text style={styles.footStrong}>{today.length} playing</Text>
              {`  ·  ${perSide} a side  ·  ${purseLabel} each`}
            </Text>
            {startButton}
          </Page>
        ) : (
          startButton
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingVertical: space.sm },
  title: { ...font.posterBlack, fontSize: 34, lineHeight: 42, color: colors.text },
  lead: { color: colors.muted, fontSize: 15, ...font.medium, marginTop: 4, lineHeight: 20 },
  count: { color: colors.faint, fontSize: 12, ...font.medium, ...type.num },
  hero: { borderRadius: 28, padding: space.xl, overflow: 'hidden', marginTop: space.lg },
  heroKicker: { color: 'rgba(255,255,255,0.85)', fontSize: 13, ...font.semibold, textAlign: 'center' },
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: space.lg },
  heroSide: { flex: 1, alignItems: 'center', gap: 10 },
  heroDisc: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  heroName: { color: '#FFFFFF', fontSize: 16, ...font.heavy, letterSpacing: -0.3, maxWidth: '100%' },
  heroMid: { alignItems: 'center', minWidth: 90, gap: 2 },
  heroPurse: { color: '#FFFFFF', fontSize: 40, lineHeight: 44, letterSpacing: -1.5, ...font.heavy, ...type.num },
  heroSub: { color: 'rgba(255,255,255,0.8)', fontSize: 13, ...font.semibold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  guestRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  input: {
    color: colors.text,
    fontSize: 15,
    ...font.medium,
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.md,
    height: 44,
  },
  question: { color: colors.muted, fontSize: 13, ...font.bold },
  bases: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  baseRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm, paddingHorizontal: space.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  catTag: { width: 52, height: 30, borderRadius: radius.sm, backgroundColor: colors.accentDim, alignItems: 'center', justifyContent: 'center' },
  catTagText: { color: colors.accentInk, fontSize: 12, ...font.heavy, letterSpacing: 0.5 },
  baseCount: { flex: 1, color: colors.muted, fontSize: 13, ...font.semibold },
  baseValue: { minWidth: 72, textAlign: 'center', color: colors.text, fontSize: 17, ...font.posterBlack, ...type.num },
  help: { color: colors.faint, fontSize: 12, ...font.regular, lineHeight: 17 },
  past: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    height: 52,
    ...edge,
  },
  pastText: { flex: 1, color: colors.muted, fontSize: 15, ...font.medium },
  pastStrong: { color: colors.text, ...font.bold },
  pastMeta: { color: colors.faint, fontSize: 12, ...font.medium },
  footWide: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  footSummary: { flex: 1, minWidth: 0, color: colors.muted, fontSize: 15, ...font.medium },
  footStrong: { color: colors.text, ...font.bold },
  startWide: { width: 320 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
