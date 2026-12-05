import { Icon } from '../../components/Icon.tsx';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Glass } from '../../components/Glass.tsx';
import { AppMark } from '../../components/AppMark.tsx';
import { useLayout } from '../../components/layout.tsx';
import { useReducedMotion } from '../../components/motion.tsx';
import { useAccess } from '../../store/sync.tsx';
import { PressableScale, type IconName } from '../../components/ui.tsx';
import { colors, font, radius, space } from '../../theme.ts';

const PAD = 6;
const GAP = 4;

type Tab = { label: string; icon: IconName; iconOn: IconName; /** Routes that light this tab up. */ owns: string[] };
// Four places, in the order they sit. Stats holds the leaderboards, the record book and the season awards together.
const TABS: Record<string, Tab> = {
  index: { label: 'Home', icon: 'home-outline', iconOn: 'home', owns: ['index'] },
  players: { label: 'Stats', icon: 'stats-chart-outline', iconOn: 'stats-chart', owns: ['players', 'records', 'awards'] },
  teams: { label: 'Teams', icon: 'shield-outline', iconOn: 'shield', owns: ['teams'] },
  profile: { label: 'Me', icon: 'person-circle-outline', iconOn: 'person-circle', owns: ['profile'] },
};
const ORDER = ['index', 'players', 'teams', 'profile'];
/** Which tab the current route belongs to. */
const activeTab = (state: BottomTabBarProps['state']) => {
  const name = state.routes[state.index]?.name;
  return ORDER.find((k) => TABS[k].owns.includes(name)) ?? 'index';
};

/**
 * A floating dock of the four places: Home, Stats, Teams and Me, and beside it, on its own, a round + for a new match,
 * always under the thumb (the tabs themselves only move between places). The active tab's pill glides to it.
 */
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const access = useAccess();
  const active = activeTab(state);
  const tabs = ORDER.map((k) => state.routes.find((r) => r.name === k)).filter((r): r is NonNullable<typeof r> => Boolean(r));
  // The highlight glides to the chosen tab rather than jumping.
  const [width, setWidth] = useState(0);
  const slot = width ? (width - PAD * 2 - GAP * (tabs.length - 1)) / tabs.length : 0;
  const x = useRef(new Animated.Value(0)).current;
  const at = Math.max(0, ORDER.indexOf(active));
  useEffect(() => {
    const to = at * (slot + GAP);
    if (still || !slot) x.setValue(to);
    else Animated.spring(x, { toValue: to, useNativeDriver: Platform.OS !== 'web', speed: 16, bounciness: 7 }).start();
  }, [at, slot, still, x]);
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
      <LinearGradient pointerEvents="none" colors={[`${colors.bg}00`, `${colors.bg}EB`, colors.bg]} style={styles.fade} />
      <Glass intensity={70} style={styles.capsule}>
      <View accessibilityRole="tablist" style={styles.tabs} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {slot > 0 && <Animated.View pointerEvents="none" style={[styles.indicator, { width: slot, transform: [{ translateX: x }] }]} />}
        {tabs.map((route) => {
          const tab = TABS[route.name];
          const on = active === route.name;
          return (
            <PressableScale
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: on }}
              scaleTo={0.92}
              onPress={() => !on && navigateToTab(route.key)}
              wrapStyle={{ flex: 1 }}
              style={styles.tab}
            >
              <Icon name={on ? tab.iconOn : tab.icon} size={23} color={on ? colors.accentInk : colors.text} />
              <Text style={[styles.tabLabel, on && { color: colors.accentInk, ...font.bold }]}>{tab.label}</Text>
            </PressableScale>
          );
        })}
      </View>
      </Glass>
      {access.score && (
        <PressableScale accessibilityLabel="New match" haptic="medium" scaleTo={0.9} onPress={() => router.push('/new')} style={styles.plus}>
          {/* The prominent tab: tinted glass, a highlight along its top edge. */}
          <View pointerEvents="none" style={styles.plusShine} />
          <Icon name="add" size={26} color={colors.onAccent} />
        </PressableScale>
      )}
    </View>
  );
}

/**
 * On a tablet or laptop the tabs are a rail down the left: the mark at the top, New match, the four places, then
 * Settings at the foot. Names show beside the icons on a laptop, under them on a tablet.
 */
function SideRail({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { desk } = useLayout();
  const access = useAccess();
  const active = activeTab(state);
  const item = (label: string, icon: IconName, on: boolean, onPress: () => void, key: string) => (
    <PressableScale
      key={key}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      scaleTo={0.96}
      onPress={onPress}
      style={[desk ? styles.railItemWide : styles.railItem, on && styles.railItemOn]}
    >
      <Icon name={icon} size={desk ? 20 : 22} color={on ? colors.onAccent : colors.muted} />
      <Text numberOfLines={1} style={[desk ? styles.railLabelWide : styles.railLabel, on && { color: colors.onAccent, ...font.heavy }]}>
        {label}
      </Text>
    </PressableScale>
  );
  return (
    <View style={[styles.rail, desk && styles.railWide, { paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.lg }]}>
      <View style={[styles.railBrand, desk && { flexDirection: 'row', gap: space.sm, alignSelf: 'stretch', paddingHorizontal: space.sm }]}>
        <AppMark size={desk ? 34 : 40} />
        {desk && <Text style={styles.railName}>Crease</Text>}
      </View>
      {access.score && (
        <PressableScale accessibilityLabel="New match" haptic="medium" onPress={() => router.push('/new')} style={desk ? styles.railNewWide : styles.railNew}>
          <Icon name="add" size={22} color={colors.onAccent} />
          {desk && <Text style={styles.railNewLabel}>New match</Text>}
        </PressableScale>
      )}
      <View style={styles.railTabs}>
        {ORDER.map((k) => {
          const route = state.routes.find((r) => r.name === k);
          if (!route) return null;
          const tab = TABS[k];
          const on = active === k;
          return item(tab.label, on ? tab.iconOn : tab.icon, on, () => !on && navigateToTab(route.key), route.key);
        })}
      </View>
      <View style={{ flex: 1 }} />
      <View style={styles.railTabs}>{item('Settings', 'settings-outline', false, () => router.push('/settings'), 'settings')}</View>
    </View>
  );
}

export default function TabsLayout() {
  const { wide } = useLayout();
  return (
    <Tabs
      tabBar={(props) => (wide ? <SideRail {...props} /> : <TabBar {...props} />)}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg }, tabBarPosition: wide ? 'left' : 'bottom' }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="players" />
      <Tabs.Screen name="teams" />
      <Tabs.Screen name="profile" />
      {/* Part of Stats: reached from its segmented bar, with the dock still showing. The dock draws only the four places,
          so these need no href: null (which would make them unreachable by address). */}
      <Tabs.Screen name="records" />
      <Tabs.Screen name="awards" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.xl,
    zIndex: 100,
    elevation: 20,
  },
  fade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  capsule: {
    flex: 1,
    height: 64,
    borderRadius: radius.pill,
    boxShadow: '0px 10px 30px rgba(0,0,0,0.16)',
  },
  tabs: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, padding: PAD },
  plusShine: { position: 'absolute', left: 1, right: 1, top: 1, height: 30, borderTopLeftRadius: 31, borderTopRightRadius: 31, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.45)' },
  plus: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
    boxShadow: `0px 10px 30px ${colors.accent}66`,
  },
  tab: {
    height: 52,
    borderRadius: radius.pill,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  indicator: {
    position: 'absolute',
    left: PAD,
    top: PAD,
    bottom: PAD,
    borderRadius: radius.pill,
    // iOS 27: the selected tab sits in a soft pill of the label colour, not a block of the tint.
    backgroundColor: `rgba(${colors.ink},0.08)`,
  },
  tabLabel: { color: colors.text, ...font.semibold, fontSize: 11, letterSpacing: 0.1 },
  rail: {
    width: 96,
    alignItems: 'center',
    gap: space.lg,
    backgroundColor: colors.surface,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  railWide: { width: 232, alignItems: 'stretch', paddingHorizontal: space.md },
  railBrand: { alignItems: 'center', marginBottom: space.sm },
  railName: { color: colors.text, ...font.posterBlack, fontSize: 22 },
  railTabs: { gap: space.xs, alignSelf: 'stretch', paddingHorizontal: space.sm },
  railItem: { alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 64, borderRadius: radius.lg, paddingVertical: space.sm },
  railItemWide: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, borderRadius: radius.md, paddingHorizontal: space.md },
  railItemOn: { backgroundColor: colors.accent },
  railLabel: { color: colors.muted, ...font.semibold, fontSize: 11 },
  railLabelWide: { color: colors.muted, ...font.semibold, fontSize: 15 },
  railNew: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  railNewWide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, height: 48, borderRadius: radius.pill, backgroundColor: colors.accent },
  railNewLabel: { color: colors.onAccent, ...font.bold, fontSize: 15 },
  tabLabelOn: { color: colors.text },
});
