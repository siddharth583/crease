import { router } from 'expo-router';
import { Icon } from '../../components/Icon.tsx';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BigHits } from '../../components/BigHits.tsx';
import { Avatar, PlayerFigure } from '../../components/Avatar.tsx';
import { Columns, Page, useLayout } from '../../components/layout.tsx';
import { RatingChips } from '../../components/Ratings.tsx';
import { BigTitle, Button, Card, IconButton, MetaPill, PageToneProvider, PressableScale, Screen, SectionLabel, Sheet, StatRow, useToast } from '../../components/ui.tsx';
import { AFTER_FLOOD, Flood, Glass, ScrollEdgeBar, GlassButton, useFloodEdge, FloodZone, HeroCard } from '../../components/Glass.tsx';
import { playerRatings } from '../../engine/ratings.ts';
import { bigHits, matchups } from '../../engine/records.ts';
import { battingAverage, bestFigures, careerStats, economy, playerKey, strikeRate } from '../../engine/stats.ts';
import { playerForEmail } from '../../engine/squad.ts';
import { photoFor } from '../../engine/photos.ts';
import { nameKey } from '../../engine/teams.ts';
import { useMatches } from '../../store/matches.tsx';
import { usePrefs } from '../../store/prefs.ts';
import { useSquad } from '../../store/squad.ts';
import { TeamCrest } from '../../components/TeamCrest.tsx';
import { RequestEditor, RoleChip, SignOutButton, SyncLine } from '../../components/ClubSync.tsx';
import { useClubSync, usePhotos, useSetPhoto } from '../../store/sync.tsx';
import { pickPhoto } from '../../store/files.ts';
import { colors, font, pageTheme, radius, space, teamTheme, type, sideTint } from '../../theme.ts';

// My profile: who's signed in and what they can do in the club, and their own cricket once they say which squad
// player they are. That choice is kept on this phone, for each account. It reads like my own player page: my side's
// colour across the top, my photo in a glass ring, my runs huge, then my numbers as a bento and the account under it.

const fmt = (n: number | null, digits = 1) => (n === null ? '–' : n.toFixed(digits));

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const edge = useFloodEdge(insets.top + 460);
  const { wide, desk, gutter } = useLayout();
  const { matches } = useMatches();
  const { squad } = useSquad();
  const photos = usePhotos();
  const setPhoto = useSetPhoto();
  const toast = useToast();
  const { prefs, setPrefs } = usePrefs();
  const sync = useClubSync();
  const scrollY = useRef(new Animated.Value(0)).current;
  const account = sync.user?.email ?? '';
  // The squad player with this account's email is them; a pick made on this phone (for anyone else) comes after.
  const byEmail = playerForEmail(squad, sync.user?.email);
  const me = prefs.me?.[account] ?? byEmail?.name;
  const choose = (name: string | null) => {
    const next = { ...(prefs.me ?? {}) };
    if (name) next[account] = name;
    else delete next[account];
    setPrefs({ me: next });
  };

  // Their squad entry and career, by the same key the player pages use.
  const player = me ? squad.find((p) => nameKey(p.name) === nameKey(me)) : undefined;
  const key = me ? playerKey({ id: '', name: '', players: [] }, me) : '';
  const career = useMemo(() => (key ? careerStats(matches).find((c) => c.key === key) : undefined), [matches, key]);
  const hits = useMemo(() => (key ? bigHits(matchups(matches), key) : []), [matches, key, squad]);
  const rated = useMemo(() => (key ? playerRatings(matches, key) : null), [matches, key]);
  // Their photo: kept under their email on the live app, so only a squad entry with this account's email can change it
  // from here (the admin links emails in The squad). A copy without the club sync keeps it on the phone.
  const myPhoto = photoFor(photos, me);
  const photoOwner = sync.status === 'unavailable' ? (player ? { name: player.name } : null) : byEmail ? { name: byEmail.name, email: account } : null;
  const [photoMenu, setPhotoMenu] = useState(false);
  const changePhoto = async (remove = false) => {
    setPhotoMenu(false);
    if (!photoOwner) return;
    try {
      const photo = remove ? null : await pickPhoto();
      if (photo === null && !remove) return;
      await setPhoto(photoOwner, photo);
      toast.show(remove ? 'Photo removed' : 'Photo updated. Everyone in the club sees it.', 'success');
    } catch (e) {
      toast.show(e instanceof Error && e.message.includes('picture') ? e.message : 'Couldn’t save the photo. Try again.', 'error');
    }
  };
  // Signed in as someone the squad knows by name: offer them first.
  const guess = !me && sync.user ? squad.find((p) => nameKey(p.name) === nameKey(sync.user!.name)) : undefined;
  const others = [...squad].sort((a, b) => a.name.localeCompare(b.name));
  // My cricket wears my side's colours, as my player page does.
  const side = teamTheme(career?.team);
  const tone = pageTheme(career?.team);
  const tint = sideTint(career?.team);

  const [query, setQuery] = useState('');
  const shown = others.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  const noSync = sync.status === 'unavailable';
  const openSettings = () => router.push('/settings');

  const accountCard = (
    <Card style={{ gap: space.md, borderRadius: 22 }}>
      <View style={styles.account}>
        <Avatar photo={myPhoto ?? sync.user?.photo} name={sync.user?.name ?? me ?? ''} size={52} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.accountName} numberOfLines={1}>
            {sync.user ? sync.user.name : me ?? 'Not signed in'}
          </Text>
          {sync.user && (
            <Text style={styles.note} numberOfLines={1}>
              {sync.user.email}
            </Text>
          )}
        </View>
        {sync.user && <RoleChip role={sync.role} />}
      </View>
      <View style={styles.rule} />
      <SyncLine />
      {sync.role === 'owner' && <Text style={styles.note}>You’re the admin: you manage the squad, the sides and who can edit.</Text>}
      {sync.role === 'scorer' && <Text style={styles.note}>You’re an editor: you can start and score matches for everyone.</Text>}
      {sync.role === 'viewer' && <Text style={styles.note}>You’re a viewer: you can watch and export everything.</Text>}
      {!noSync &&
        (sync.user ? (
          <SignOutButton />
        ) : (
          <Button icon="logo-google" label={sync.status === 'signing-in' ? 'Signing in…' : 'Sign in with Google'} disabled={sync.status === 'signing-in' || sync.status === 'starting'} onPress={() => void sync.signIn()} />
        ))}
      <RequestEditor />
    </Card>
  );
  // Settings as a row of its own, under the account: the way in from the page body, as well as from the glass button.
  const settingsRow = (
    <PressableScale scaleTo={0.98} onPress={openSettings} accessibilityLabel="Settings" style={styles.settingsRow}>
      <View style={styles.rowIcon}>
        <Icon name="settings-outline" size={18} color={colors.muted} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowTitle}>Settings</Text>
        <Text style={styles.note} numberOfLines={1}>
          Sync, appearance, backups
        </Text>
      </View>
      <Icon name="chevron-forward" size={16} color={colors.faint} />
    </PressableScale>
  );
  const waiting = sync.role === 'owner' && sync.requests.length > 0 && (
    <View style={styles.waiting}>
      <View style={styles.waitingIcon}>
        <Icon name="person-add" size={16} color={colors.onAccent} />
      </View>
      <Text style={[styles.body, { flex: 1 }]}>
        {sync.requests.length === 1 ? `${sync.requests[0].name} wants` : `${sync.requests.length} people want`} to be an editor.
      </Text>
      <PressableScale accessibilityLabel="Review" onPress={openSettings} style={styles.waitingButton}>
        <Icon name="people-outline" size={15} color={colors.bg} />
        <Text style={styles.waitingButtonText}>Review</Text>
      </PressableScale>
    </View>
  );
  const linked = byEmail && !prefs.me?.[account];
  const won = career?.history.filter((h) => h.won === true).length ?? 0;

  // The top of the page, on the flood: me standing there (or my initials in a glass ring), the name huge, a few facts as pills, my runs as
  // the one big number, then the photo buttons.
  const heroCard = (
    <View style={styles.heroBare}>
      <View style={[styles.who, wide && { flexDirection: 'row', alignItems: 'center', gap: space.xl }]}>
        <View style={{ alignSelf: 'flex-start' }}>
          <PlayerFigure
            photo={myPhoto ?? sync.user?.photo}
            width={desk ? 190 : 150}
            height={desk ? 220 : 176}
            fallback={
              <Glass tone="onColor" style={[styles.ring, desk && styles.ringDesk, tone?.kit && { borderWidth: 1.5, borderColor: tone.kit.gold }]}>
                <Avatar photo={myPhoto ?? sync.user?.photo} name={me ?? ''} size={desk ? 152 : 120} />
              </Glass>
            }
          />
          {photoOwner ? (
            <PressableScale accessibilityLabel={myPhoto ? 'Change or remove my photo' : 'Add my photo'} onPress={() => (myPhoto ? setPhotoMenu(true) : void changePhoto())} scaleTo={0.9} hitSlop={8} style={styles.camera}>
              <Icon name="camera" size={16} color="#000000" />
            </PressableScale>
          ) : null}
        </View>
        <View style={{ gap: space.md, flexShrink: 1 }}>
          <Text style={[styles.heroName, wide && styles.heroNameWide, tone?.kit && { color: tone.kit.type }]} numberOfLines={2} accessibilityRole="header">
            {me}
          </Text>
          <View style={styles.pills}>
            {career?.team ? (
              <View style={styles.teamPill}>
                <TeamCrest name={career.team} size={18} />
                <Text style={styles.teamPillText} numberOfLines={1}>
                  {career.team}
                </Text>
              </View>
            ) : null}
            {rated?.form != null && <MetaPill onTint icon="flame" label={`Form ${rated.form.toFixed(1)}`} />}
            {player?.keeper ? <MetaPill onTint icon="hand-left-outline" label={player.keeper === true ? 'Wicketkeeper' : 'Sometimes keeps'} /> : null}
            {linked ? <MetaPill onTint icon="link-outline" label="Linked by your email" /> : null}
          </View>
        </View>
      </View>
      <View accessibilityLabel={`${career?.batting.runs ?? 0} runs`}>
        <View style={styles.figRow}>
          <Text style={[styles.heroFig, wide && styles.heroFigWide]}>{(career?.batting.runs ?? 0).toLocaleString()}</Text>
          <Text style={styles.heroFigUnit}>runs</Text>
        </View>
      </View>
      <HeroCard style={[styles.heroGlass, wide && { maxWidth: 560 }]}>
        <StatRow
          size={24}
          items={[
            { value: (career?.matches ?? 0).toLocaleString(), label: 'Matches' },
            { value: (career?.bowling.wickets ?? 0).toLocaleString(), label: 'Wickets' },
            { value: won.toLocaleString(), label: 'Won' },
          ]}
        />
      </HeroCard>
      {!photoOwner && me && sync.user ? (
        <Text style={styles.heroNote}>To set your photo, ask the admin to add {account} to your name in The squad.</Text>
      ) : null}
    </View>
  );

  // My numbers as a bento: the average tall with a bar for each recent innings, strike rate and best beside it, the
  // bowling and catches across under them.
  const innings = (career?.history ?? []).filter((h) => h.bat).slice(0, 8).reverse();
  const average = career ? battingAverage(career) : null;
  const peak = Math.max(1, ...innings.map((h) => h.bat!.runs), average ?? 0);
  const tiles = career && (
    <View style={styles.bento}>
      <View style={styles.bentoRow}>
        <View style={[styles.tile, styles.tileTall]}>
          <View style={styles.tileHead}>
            <Icon name="cricket" size={15} color={side.ink} />
            <Text style={styles.tileLabel}>Average</Text>
          </View>
          <Text style={[styles.tileHuge, desk && { fontSize: 64, lineHeight: 70 }]} numberOfLines={1} adjustsFontSizeToFit>
            {fmt(average)}
          </Text>
          <Text style={styles.tileFoot}>runs per dismissal</Text>
          {/* A capsule for each recent innings in my side's colour (a fifty gold, a duck red) and my average as a dashed
              rule, like the Runs tile on Home. */}
          {innings.length > 1 && (
            <View style={styles.spark} accessibilityLabel={`Runs in my last ${innings.length} innings: ${innings.map((h) => h.bat!.runs).join(', ')}`}>
              {innings.map((h) => {
                const runs = h.bat!.runs;
                const col = runs >= 50 ? colors.gold : runs === 0 && !h.bat!.notOut ? colors.danger : side.accent;
                return <View key={h.matchId} style={[styles.sparkBar, { height: `${Math.max(8, (runs / peak) * 100)}%`, backgroundColor: col }]} />;
              })}
            </View>
          )}
        </View>
        <View style={styles.bentoCol}>
          <View style={styles.tile}>
            <Text style={styles.tileLabel}>Strike rate</Text>
            <Text style={styles.tileBig}>{fmt(strikeRate(career), 0)}</Text>
            <Text style={styles.tileFoot}>runs per 100 balls</Text>
          </View>
          <View style={styles.tile}>
            <Text style={styles.tileLabel}>Highest</Text>
            <Text style={styles.tileBig}>
              {career.batting.highest}
              {career.batting.highestNotOut ? '*' : ''}
            </Text>
            <Text style={styles.tileFoot}>runs</Text>
          </View>
        </View>
      </View>
      <View style={[styles.tile, styles.tileWide]}>
        {[
          ['Best bowling', bestFigures(career), 'wickets/runs', colors.danger],
          ['Economy', fmt(economy(career), 2), 'runs an over', colors.text],
          ['Catches', String(career.fielding.catches), 'taken', colors.text],
        ].map(([label, value, unit, col], i) => (
          <View key={label} style={[{ flex: 1, minWidth: 0, gap: 2 }, i > 0 && styles.tileSplit]} accessibilityLabel={`${label}: ${value} ${unit}`}>
            <Text style={styles.tileLabel} numberOfLines={1}>
              {label}
            </Text>
            <Text style={[styles.tileMid, { color: col }]} numberOfLines={1} adjustsFontSizeToFit>
              {value}
            </Text>
            <Text style={styles.tileFoot} numberOfLines={1}>
              {unit}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
  const ratingsCard = career && rated && rated.history.length > 0 && (
    <View>
      <SectionLabel sub="newest first">Match ratings</SectionLabel>
      <Card style={{ borderRadius: 22 }}>
        <RatingChips history={rated.history} />
      </Card>
    </View>
  );
  const careerBody = career ? (
    <>
      <View>
        <SectionLabel flush sub="at a glance">
          My numbers
        </SectionLabel>
        {tiles}
      </View>
      {ratingsCard}
      <View>
        <BigHits hits={hits} first={(me ?? '').split(' ')[0]} limit={3} />
      </View>
      <Button icon="podium-outline" label="My full player page" onPress={() => router.push({ pathname: '/player/[key]', params: { key: career.key } })} style={{ marginTop: space.lg }} />
    </>
  ) : (
    <View>
      <SectionLabel flush sub="at a glance">
        My numbers
      </SectionLabel>
      <Card style={{ borderRadius: 22 }}>
        <Text style={styles.note}>Your numbers start after your first match.</Text>
      </Card>
    </View>
  );

  // First run: say who you are with one tap. The welcome on the flood, the squad to pick from under it.
  const pickerHero = (
    <View style={styles.heroBare}>
      <BigTitle onTint title="Welcome" sub="Who are you?" />
      {guess && (
        <PressableScale accessibilityLabel={`Yes, I’m ${guess.name}`} onPress={() => choose(guess.name)} style={styles.heroGo}>
          <Icon name="checkmark" size={18} color="#000000" />
          <Text style={styles.heroGoText} numberOfLines={1}>
            Yes, I’m {guess.name}
          </Text>
        </PressableScale>
      )}
    </View>
  );
  const picker = (
    <View>
      <SectionLabel flush sub={`${others.length} players`}>
        The squad
      </SectionLabel>
      <View style={styles.search}>
        <Icon name="search" size={16} color={colors.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search the squad" placeholderTextColor={colors.faint} accessibilityLabel="Search the squad" style={styles.searchInput} />
      </View>
      <View style={styles.wrap}>
        {shown.map((p) => (
          <PressableScale key={p.id} accessibilityLabel={p.name} onPress={() => choose(p.name)} scaleTo={0.94} style={styles.nameChip}>
            <Avatar photo={photoFor(photos, p.name)} name={p.name} size={30} />
            <Text style={styles.nameChipText}>{p.name}</Text>
          </PressableScale>
        ))}
        {!shown.length && <Text style={styles.note}>No one in the squad matches that.</Text>}
      </View>
    </View>
  );

  const accountBlock = (
    <View>
      <SectionLabel flush={wide && !me} sub="and club">
        Account
      </SectionLabel>
      <View style={{ gap: space.md }}>
        {waiting || null}
        {accountCard}
        {settingsRow}
      </View>
    </View>
  );

  const topBar = (
    <View style={styles.topBar}>
      <View style={styles.topRow}>
        <Text style={styles.wordmark} accessibilityRole="header">
          Me
        </Text>
        <GlassButton icon="settings-outline" label="Settings" onPress={openSettings} />
      </View>
      {me && career ? (
        <View style={{ alignSelf: 'flex-start' }}>
          <MetaPill onTint label={`${career.matches} match${career.matches === 1 ? '' : 'es'} this season`} />
        </View>
      ) : null}
    </View>
  );

  const body: ReactNode = wide ? (
    <Columns weights={[3, 2]} gap={space.lg}>
      <View style={{ gap: space.md }}>{me ? careerBody : picker}</View>
      <View style={{ gap: space.md }}>{accountBlock}</View>
    </Columns>
  ) : (
    <>
      {me ? careerBody : picker}
      {accountBlock}
    </>
  );

  const dockPad = wide ? insets.bottom + space.xxl : 130;
  return (
    <PageToneProvider value={tone}>
      <Screen style={{ paddingTop: 0 }}>
        <Animated.ScrollView
          contentContainerStyle={{ paddingHorizontal: wide ? gutter : space.lg, paddingTop: insets.top + space.sm, paddingBottom: dockPad }}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: Platform.OS !== 'web' })}
        >
          <Flood motif="bat" team={career?.team} tint={tint} height={edge.height} fade={edge.fade} />
          {/* The bar and the hero sit on my colour; measured, so the flood fades out just under them and the page starts below. */}
          <FloodZone tint={tint} onLayout={edge.onLayout}>
            <Page>
              {topBar}
              {me ? heroCard : pickerHero}
            </Page>
          </FloodZone>
          <Page style={{ marginTop: AFTER_FLOOD }}>{body}</Page>
        </Animated.ScrollView>
        <ScrollEdgeBar y={scrollY} from={me ? 260 : 120} title={me ?? 'Me'} right={<IconButton icon="settings-outline" label="Settings" onPress={openSettings} />} />
        {/* The camera badge's choices once there is a photo: a new one, or none. Rare, so off the hero. */}
        <Sheet visible={photoMenu} onClose={() => setPhotoMenu(false)} title="Your photo">
          <View style={styles.optionGroup}>
            <PressableScale accessibilityLabel="Choose a new photo" onPress={() => void changePhoto()} style={styles.option}>
              <Icon name="image-outline" size={20} color={colors.accentInk} />
              <Text style={styles.optionText}>Choose a new photo</Text>
            </PressableScale>
            <View style={styles.rule} />
            <PressableScale accessibilityLabel="Remove my photo" onPress={() => void changePhoto(true)} style={styles.option}>
              <Icon name="trash-outline" size={20} color={colors.danger} />
              <Text style={[styles.optionText, { color: colors.danger }]}>Remove photo</Text>
            </PressableScale>
          </View>
        </Sheet>
        {toast.element}
      </Screen>
    </PageToneProvider>
  );
}

const styles = StyleSheet.create({
  optionGroup: { backgroundColor: colors.surfaceHi, borderRadius: radius.xl, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 56 },
  optionText: { color: colors.text, fontSize: 17, ...font.regular },
  note: { color: colors.muted, fontSize: 13, ...font.regular, lineHeight: 18 },
  body: { color: colors.text, fontSize: 15, ...font.semibold },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  account: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  accountName: { color: colors.text, fontSize: 17, ...font.semibold },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  settingsRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: 22, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 64 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.inset, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: colors.text, fontSize: 17, ...font.semibold },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56, paddingVertical: 6, paddingLeft: space.md, paddingRight: 6, borderRadius: 22, backgroundColor: colors.goldDim },
  waitingIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  waitingButton: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: space.lg, borderRadius: radius.pill, backgroundColor: colors.text },
  waitingButtonText: { color: colors.bg, fontSize: 15, ...font.semibold },

  // On the flood: white type on my side's colour.
  topBar: { gap: space.sm, marginBottom: space.xl },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wordmark: { color: '#FFFFFF', fontSize: 28, ...font.heavy, letterSpacing: -0.8 },
  heroBare: { gap: space.xl, paddingBottom: space.sm },
  who: { gap: space.lg },
  ring: { width: 136, height: 136, borderRadius: 68, alignItems: 'center', justifyContent: 'center' },
  ringDesk: { width: 172, height: 172, borderRadius: 86 },
  camera: { position: 'absolute', right: 6, bottom: 6, width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 4px 14px rgba(0,0,0,0.25)' },
  heroName: { color: '#FFFFFF', fontSize: 44, lineHeight: 48, ...font.heavy, letterSpacing: -1.6 },
  heroNameWide: { fontSize: 60, lineHeight: 64, letterSpacing: -2.4 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  teamPill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 26, paddingLeft: 4, paddingRight: 10, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.2)', maxWidth: 220 },
  teamPillText: { color: '#FFFFFF', fontSize: 12, ...font.semibold, flexShrink: 1 },
  figRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, marginTop: -space.md },
  heroFig: { color: '#FFFFFF', fontSize: 104, lineHeight: 108, ...font.heavy, letterSpacing: -4.5, ...type.num },
  heroFigWide: { fontSize: 120, lineHeight: 124, letterSpacing: -5 },
  heroFigUnit: { color: 'rgba(255,255,255,0.7)', fontSize: 24, ...font.heavy, letterSpacing: -0.5, marginBottom: 18 },
  heroGlass: { borderRadius: 22, padding: space.lg, marginTop: -space.sm },
  heroNote: { color: 'rgba(255,255,255,0.82)', fontSize: 15, ...font.medium, lineHeight: 21, maxWidth: 420 },
  heroGo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 56, paddingHorizontal: space.xl, borderRadius: radius.pill, backgroundColor: '#FFFFFF', boxShadow: '0px 10px 30px rgba(0,0,0,0.25)' },
  heroGoText: { color: '#000000', ...font.semibold, fontSize: 17 },

  // The squad to pick from, on the page.
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 44, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: colors.surface, marginBottom: space.md },
  searchInput: { flex: 1, color: colors.text, fontSize: 17, ...font.regular, height: 44 },
  nameChip: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, paddingLeft: 9, paddingRight: space.lg, borderRadius: radius.pill, backgroundColor: colors.surface },
  nameChipText: { color: colors.text, fontSize: 15, ...font.semibold },

  // Bento, as on Home.
  bento: { gap: space.sm },
  bentoRow: { flexDirection: 'row', gap: space.sm },
  bentoCol: { flex: 1, gap: space.sm },
  tile: { backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: 4, justifyContent: 'center' },
  tileTall: { flex: 1.2, minHeight: 232, justifyContent: 'flex-start' },
  tileWide: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tileSplit: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border, paddingLeft: space.md },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileLabel: { color: colors.muted, fontSize: 13, ...font.semibold },
  tileHuge: { color: colors.text, fontSize: 56, lineHeight: 62, ...font.heavy, letterSpacing: -2.2, ...type.num, marginTop: 4 },
  tileBig: { color: colors.text, fontSize: 32, lineHeight: 38, ...font.heavy, letterSpacing: -1, ...type.num },
  tileMid: { color: colors.text, fontSize: 26, lineHeight: 32, ...font.heavy, letterSpacing: -0.8, ...type.num },
  tileFoot: { color: colors.faint, fontSize: 12, ...font.medium },
  spark: { flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'flex-end', gap: 3, marginTop: space.md },
  sparkBar: { flex: 1, borderRadius: 999, minWidth: 4 },
});
