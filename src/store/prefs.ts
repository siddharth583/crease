import { File, Paths } from 'expo-file-system';
import { createContext, createElement, useCallback, useContext, useState, type ReactNode } from 'react';
import { reloadAppAsync } from 'expo';
import { DevSettings, Platform } from 'react-native';

// Per-phone preferences, read synchronously at start-up.

export type Prefs = {
  /** When the last full backup was exported (ms), for the reminder. */
  lastBackup: number | null;
  /** Which squad player each account on this phone is (by email, or '' signed out), for My profile. */
  me?: Record<string, string>;
  /** Fours, sixes, wickets and milestones get their flash and confetti. */
  celebrate: boolean;
  /** Light, dark, or whatever the phone is set to. Read once at start-up: the colours are fixed for the session. */
  appearance?: Appearance;
};

export type Appearance = 'system' | 'light' | 'dark';

const DEFAULTS: Prefs = { lastBackup: null, celebrate: true };
const KEY = 'crease.prefs.v1';

function prefsFile() {
  return new File(Paths.document, 'crease-prefs.json');
}

function read(): Prefs {
  try {
    const raw =
      Platform.OS === 'web'
        ? typeof localStorage !== 'undefined'
          ? localStorage.getItem(KEY)
          : null
        : prefsFile().exists
          ? prefsFile().textSync()
          : null;
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

function write(p: Prefs) {
  try {
    const raw = JSON.stringify(p);
    if (Platform.OS === 'web') localStorage.setItem(KEY, raw);
    else {
      const f = prefsFile();
      if (!f.exists) f.create();
      f.writeSync(raw);
    }
  } catch {
    // Preferences are a convenience; losing one is not worth an error.
  }
}

/** As saved when the app started. */
export const startupPrefs: Prefs = read();

/** Restart the app in place (for a change of light or dark): a blink, with every match still there. */
export function reloadApp() {
  if (Platform.OS === 'web') {
    window.location.reload();
    return;
  }
  reloadAppAsync('Appearance changed').catch(() => {
    if (__DEV__) DevSettings.reload();
  });
}

/** Wear another appearance now: saved, then the app blinks and comes back in it. */
export function applyAppearance(appearance: Appearance) {
  write({ ...read(), appearance });
  reloadApp();
}

type PrefsStore = { prefs: Prefs; setPrefs: (patch: Partial<Prefs>) => void };
const PrefsContext = createContext<PrefsStore | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, set] = useState<Prefs>(startupPrefs);
  const setPrefs = useCallback((patch: Partial<Prefs>) => {
    set((p) => {
      const next = { ...p, ...patch };
      write(next);
      return next;
    });
  }, []);
  return createElement(PrefsContext.Provider, { value: { prefs, setPrefs } }, children);
}

export function usePrefs(): PrefsStore {
  const store = useContext(PrefsContext);
  if (!store) throw new Error('usePrefs must be used inside PrefsProvider');
  return store;
}
