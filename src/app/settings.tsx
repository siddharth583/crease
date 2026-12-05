import { Icon } from '../components/Icon.tsx';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppMark } from '../components/AppMark.tsx';
import { ClubSyncSettings, GroupHeader, SignOutButton } from '../components/ClubSync.tsx';
import { SeamDivider } from '../components/cricket.tsx';
import { ExportSheet } from '../components/ExportSheet.tsx';
import { Columns, Page, useLayout } from '../components/layout.tsx';
import { Rise } from '../components/motion.tsx';
import { BigTitle, Button, Card, Chip, IconButton, PressableScale, Screen, ToggleRow, useToast, WideHead, type IconName } from '../components/ui.tsx';
import { useMatches } from '../store/matches.tsx';
import { applyAppearance, usePrefs, type Appearance } from '../store/prefs.ts';
import { useMatchFiles } from '../store/useMatchFiles.ts';
import { useAccess, useClubSync } from '../store/sync.tsx';
import { colors, followsPhone, font, isDay, radius, schemes, space } from '../theme.ts';

/** When this copy was built: stamped into the web page at build time (scripts/base-path.mjs); none on the dev server. */
function builtOn() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  const at = Date.parse(document.querySelector('meta[name="crease-built"]')?.getAttribute('content') ?? '');
  return Number.isNaN(at) ? null : new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}


/** One thing you can do with your data: what it is, in a sentence, and the button. */
function DataRow({ icon, title, body, children }: { icon: IconName; title: string; body: string; children: ReactNode }) {
  return (
    <View style={styles.dataRow}>
      <View style={styles.dataHead}>
        <Icon name={icon} size={20} color={colors.accentInk} />
        <Text style={styles.dataTitle}>{title}</Text>
      </View>
      <Text style={styles.note}>{body}</Text>
      {children}
    </View>
  );
}

/** A tiny phone in one palette: the page, a hero card, two rows and the + under the thumb. */
function MiniPhone({ c }: { c: (typeof schemes)['light'] }) {
  return (
    <View style={[styles.mini, { backgroundColor: c.bg }]}>
      <View style={[styles.miniBar, { width: '55%', backgroundColor: c.text }]} />
      <View style={[styles.miniBar, { width: '38%', backgroundColor: c.faint, marginTop: 3 }]} />
      <View style={[styles.miniHero, { backgroundColor: c.accent }]} />
      <View style={[styles.miniCard, { backgroundColor: c.surface }]} />
      <View style={[styles.miniCard, { backgroundColor: c.surface, height: 12 }]} />
      <View style={styles.miniDock}>
        <View style={[styles.miniTabs, { backgroundColor: c.surface }]} />
        <View style={[styles.miniPlus, { backgroundColor: c.accent }]} />
      </View>
    </View>
  );
}

const LOOKS: { key: Appearance; label: string }[] = [
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
  { key: 'system', label: 'Automatic' },
];

/** Light, dark or follow the phone, as three little phones; the chosen one gets a ring and a tick. */
function AppearancePicker() {
  const { prefs } = usePrefs();
  const current = prefs.appearance ?? (isDay && !followsPhone ? 'light' : 'system');
  return (
    <>
      <GroupHeader icon="color-palette-outline" title="Appearance" hint="Automatic follows your phone" />
      <Card style={styles.looks}>
        {LOOKS.map(({ key, label }) => {
          const on = current === key;
          return (
            <PressableScale
              key={key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${label} appearance`}
              scaleTo={0.95}
              onPress={() => !on && applyAppearance(key)}
              wrapStyle={{ flex: 1 }}
              style={styles.look}
            >
              <View style={[styles.lookFrame, on && { borderColor: colors.accent }]}>
                {key === 'system' ? (
                  // Light on the left, dark on the right: the same phone, split down the middle.
                  <View style={{ flex: 1 }}>
                    <MiniPhone c={schemes.light} />
                    <View style={styles.half}>
                      <View style={styles.halfInner}>
                        <MiniPhone c={schemes.dark} />
                      </View>
                    </View>
                  </View>
                ) : (
                  <MiniPhone c={schemes[key]} />
                )}
              </View>
              <Text style={[styles.lookLabel, on && { color: colors.text }]}>{label}</Text>
              <View style={[styles.lookTick, on ? { backgroundColor: colors.accent, borderColor: colors.accent } : { borderColor: colors.borderHi }]}>
                {on && <Icon name="checkmark" size={13} color={colors.onAccent} />}
              </View>
            </PressableScale>
          );
        })}
      </Card>
    </>
  );
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { wide, gutter } = useLayout();
  const { prefs, setPrefs } = usePrefs();
  const { matches } = useMatches();
  const toast = useToast();
  const { exportEverything, exportAs, exportRecordBook, importFile } = useMatchFiles(toast.show);
  const [exporting, setExporting] = useState(false);
  const { admin } = useAccess();
  const { user } = useClubSync();
  const [built] = useState(builtOn);
  const [backing, setBacking] = useState(false);

  const backedUp = prefs.lastBackup
    ? `Last backup ${new Date(prefs.lastBackup).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`
    : 'Never backed up';

  const scoring = (
    <>
      <GroupHeader icon="tennisball-outline" title="Scoring" />
      <Card>
        <ToggleRow
          label="Celebrations"
          hint="Fours, sixes, wickets, fifties"
          value={prefs.celebrate}
          onChange={(celebrate) => setPrefs({ celebrate })}
        />
      </Card>
    </>
  );
  const data = (
    <>
      <GroupHeader icon="archive-outline" title="Data" hint="Back up, share, print" />
      <Card style={{ gap: space.md }}>
        <DataRow
          icon="cloud-upload-outline"
          title="Back up all matches"
          body="Every match, side, squad and auction in one file."
        >
          <View style={styles.backupLine}>
            <Icon name={prefs.lastBackup ? 'checkmark-circle' : 'alert-circle-outline'} size={16} color={prefs.lastBackup ? colors.accent : colors.gold} />
            <Text style={[styles.note, { color: prefs.lastBackup ? colors.muted : colors.gold }]}>{backedUp}</Text>
          </View>
          <Button
            variant="ghost"
            label={backing ? 'Making the backup…' : 'Back up everything'}
            icon="cloud-upload-outline"
            disabled={backing}
            onPress={async () => {
              setBacking(true);
              try {
                if (await exportEverything()) setPrefs({ lastBackup: Date.now() });
              } finally {
                setBacking(false);
              }
            }}
          />
        </DataRow>
        <SeamDivider />
        <DataRow icon="document-text-outline" title="Share matches" body="As a PDF, a picture or a match file.">
          <Button variant="ghost" label="Export matches as PDF, picture or file" icon="share-social-outline" disabled={!matches.length} onPress={() => setExporting(true)} />
        </DataRow>
        <SeamDivider />
        <DataRow icon="trophy-outline" title="Record book" body="Every record from every match.">
          <View style={styles.chips}>
            <Chip icon="document-text-outline" label="PDF" disabled={!matches.length} onPress={() => void exportRecordBook('pdf')} />
            <Chip icon="image-outline" label="Picture" disabled={!matches.length} onPress={() => void exportRecordBook('image')} />
            <Chip icon="swap-horizontal" label="File" disabled={!matches.length} onPress={() => void exportRecordBook('file')} />
          </View>
        </DataRow>
        {admin && (
          <>
            <SeamDivider />
            <DataRow
              icon="push-outline"
              title="Import a backup or match file"
              body="Only adds. Nothing is doubled."
            >
              <Button variant="ghost" label="Import a backup or match file" icon="push-outline" onPress={() => importFile()} />
            </DataRow>
          </>
        )}
      </Card>
    </>
  );
  const about = (
    <>
      <GroupHeader icon="information-circle-outline" title="About" />
      <View style={styles.about}>
        <AppMark size={52} />
        <View style={{ flex: 1 }}>
          <Text style={styles.aboutName}>Crease</Text>
          <Text style={styles.aboutSub}>A scorer for the club, from the first ball to the last.</Text>
          <Text style={styles.version}>
            Version {Constants.expoConfig?.version ?? ''}
            {built ? ` · built ${built}` : ''}
          </Text>
        </View>
      </View>
    </>
  );
  const danger = user ? (
    <>
      <GroupHeader icon="warning-outline" title="Danger zone" />
      <Card style={[{ gap: space.sm }, styles.dangerCard]}>
        <Text style={styles.note}>Matches stay safe in the club.</Text>
        <SignOutButton />
      </Card>
    </>
  ) : null;

  const groups = wide
    ? null
    : [<AppearancePicker key="a" />, <ClubSyncSettings key="c" />, scoring, data, about, danger];

  return (
    <Screen>
      {wide ? (
        // Back and the title on one line, lined up with the page's centred column.
        <View style={{ paddingHorizontal: gutter, paddingTop: space.lg }}>
          <Page max={1040}>
            <WideHead title="Settings" onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          </Page>
        </View>
      ) : (
        <View style={styles.header}>
          <IconButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </View>
      )}
      <ScrollView
        contentContainerStyle={
          wide
            ? { paddingHorizontal: gutter, paddingBottom: insets.bottom + space.xxl }
            : { padding: space.lg, paddingTop: 0, paddingBottom: insets.bottom + space.xxl }
        }
      >
        {wide ? (
          // A tablet or laptop: the club on one side, scoring and the data on the other.
          <Page max={1040}>
            <Columns gap={space.xl}>
              <View>
                <Rise>
                  <ClubSyncSettings />
                </Rise>
                <Rise index={1}>{about}</Rise>
                <Rise index={2}>{danger}</Rise>
              </View>
              <View>
                <Rise>
                  <AppearancePicker />
                </Rise>
                <Rise index={1}>{scoring}</Rise>
                <Rise index={2}>{data}</Rise>
              </View>
            </Columns>
          </Page>
        ) : (
          <>
            <BigTitle title="Settings" sub={user ? `Signed in as ${user.name ?? user.email}` : 'Make Crease yours'} style={{ marginBottom: space.sm }} />
            {groups!.map((g, i) => (
              <Rise key={i} index={i}>
                {g}
              </Rise>
            ))}
          </>
        )}
      </ScrollView>
      <ExportSheet
        visible={exporting}
        matches={matches}
        onClose={() => setExporting(false)}
        onExport={(format, chosen) => {
          setExporting(false);
          exportAs(format, chosen);
        }}
      />
      {toast.element}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', paddingHorizontal: space.lg, paddingVertical: space.sm },
  title: { ...font.bold, fontSize: 34, lineHeight: 41, color: colors.text, letterSpacing: 0.4 },
  note: { color: colors.muted, fontSize: 13, ...font.regular, lineHeight: 19 },
  tileTitle: { color: colors.muted, fontSize: 15, ...font.bold },
  tileHint: { color: colors.faint, fontSize: 11, ...font.medium, paddingHorizontal: 4, paddingBottom: 4 },
  dataRow: { gap: space.sm },
  dataHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dataTitle: { color: colors.text, fontSize: 15, ...font.bold },
  backupLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  about: { flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.lg, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface },
  aboutName: { color: colors.text, ...font.heavy, fontSize: 22, letterSpacing: -0.4 },
  aboutSub: { color: colors.muted, fontSize: 13, ...font.regular, marginTop: 2 },
  version: { color: colors.faint, fontSize: 12, ...font.semibold, marginTop: 8 },
  half: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '50%', overflow: 'hidden', borderTopRightRadius: 14, borderBottomRightRadius: 14 },
  halfInner: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '200%' },
  looks: { flexDirection: 'row', gap: space.md, paddingVertical: space.lg },
  look: { alignItems: 'center', gap: 8 },
  lookFrame: { width: '100%', aspectRatio: 0.62, borderRadius: 18, borderWidth: 2.5, borderColor: 'transparent', padding: 3 },
  lookLabel: { color: colors.muted, fontSize: 13, ...font.semibold },
  lookTick: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  mini: { flex: 1, borderRadius: 14, padding: 8, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(128,128,128,0.3)' },
  miniBar: { height: 5, borderRadius: 3 },
  miniHero: { height: '30%', borderRadius: 7, marginTop: 7 },
  miniCard: { height: 18, borderRadius: 6, marginTop: 5 },
  miniDock: { position: 'absolute', left: 6, right: 6, bottom: 6, flexDirection: 'row', gap: 3 },
  miniTabs: { flex: 1, height: 12, borderRadius: 6 },
  miniPlus: { width: 12, height: 12, borderRadius: 6 },
  dangerCard: { borderColor: colors.dangerDim },
});
