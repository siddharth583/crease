import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Appearance, AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '../components/ErrorBoundary.tsx';
import { MatchesProvider } from '../store/matches.tsx';
import { PrefsProvider, reloadApp } from '../store/prefs.ts';
import { SquadProvider } from '../store/squad.ts';
import { SyncProvider } from '../store/sync.tsx';
import { colors, followsPhone, isDay, startupScheme } from '../theme.ts';

/**
 * Light or dark follows the phone. Every screen's colours are fixed when the app starts (that keeps scrolling and
 * scoring fast), so when the phone's setting has changed the app reloads itself: a blink, with every match still there.
 * It waits until the app is in front, because iOS briefly flips the appearance of apps in the background while it
 * takes their snapshots for the app switcher.
 */
function useFollowAppearance() {
  useEffect(() => {
    if (!followsPhone) return;
    const check = () => {
      const now = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
      if (now !== startupScheme && AppState.currentState === 'active') reloadApp();
    };
    const a = Appearance.addChangeListener(check);
    const b = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
}

export default function RootLayout() {
  useFollowAppearance();
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
      <PrefsProvider>
      <SquadProvider>
      <MatchesProvider>
      <SyncProvider>
        <StatusBar style={isDay ? 'dark' : 'light'} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
            animation: 'slide_from_right',
          }}
        />
      </SyncProvider>
      </MatchesProvider>
      </SquadProvider>
      </PrefsProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
