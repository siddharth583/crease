import { Appearance, Platform } from 'react-native';
import type { BallTone } from './engine/engine.ts';
import { startupPrefs } from './store/prefs.ts';

// Apple's system colours (Human Interface Guidelines › Color), light and dark, following the phone's own setting.
// The grouped look of Settings and Fitness: a grey page, white (or near-black) cards on it, separators between rows.
// One tint, System Green, for what you can tap or have selected; yellow for honours; red for wickets and deleting.
// Where Apple's standard colour is under 4.5:1 for small text, its accessible ("Increase Contrast") variant is used.

const DARK = {
  /** systemGroupedBackground */
  bg: '#000000',
  /** secondarySystemGroupedBackground: cards. */
  surface: '#1C1C1E',
  /** tertiarySystemGroupedBackground: a chip or row raised inside a card. */
  surfaceHi: '#2C2C2E',
  /** separator, and its opaque version for a stronger line. */
  border: 'rgba(84,84,88,0.45)',
  borderHi: 'rgba(84,84,88,0.85)',
  /** label */
  text: '#FFFFFF',
  /** secondaryLabel, accessible: supporting text. */
  muted: '#AEAEB2',
  /** systemGray, accessible: small print and captions. */
  faint: '#98989D',
  /** System Green: buttons and what's selected, nothing else. */
  accent: '#30D158',
  /** The tint as text or an icon. */
  accentInk: '#30D158',
  accentDim: 'rgba(48,209,88,0.16)',
  onAccent: '#000000',
  /** System Cyan: data only (a chart's second series). */
  cyan: '#64D2FF',
  cyanDim: 'rgba(100,210,255,0.16)',
  /** System Yellow: honours (trophies, medals, Man of the Match, records). */
  gold: '#FFD60A',
  goldDim: 'rgba(255,214,10,0.16)',
  /** System Red, accessible: wickets, the live dot, deleting. */
  danger: '#FF6961',
  dangerDim: 'rgba(255,69,58,0.18)',
  /** System Purple, accessible: data only (a chart's third series). */
  violet: '#DA8FFF',
  violetDim: 'rgba(191,90,242,0.18)',
  /** "r,g,b" of the label colour, for faint tracks and lines: rgba(${ink}, a). */
  ink: '255,255,255',
  stripe: '255,255,255',
  /** tertiarySystemFill: a recessed panel inside a card. */
  inset: 'rgba(118,118,128,0.24)',
  scrim: 'rgba(0,0,0,0.6)',
};

const LIGHT: typeof DARK = {
  bg: '#F2F2F7',
  surface: '#FFFFFF',
  surfaceHi: '#F2F2F7',
  border: 'rgba(60,60,67,0.18)',
  borderHi: 'rgba(60,60,67,0.32)',
  text: '#000000',
  muted: '#3C3C43',
  faint: '#636366',
  /** System Green, accessible: white type on it. */
  accent: '#248A3D',
  /** A shade darker, so green text reads on the grey page too. */
  accentInk: '#1B7330',
  accentDim: 'rgba(52,199,89,0.14)',
  onAccent: '#FFFFFF',
  cyan: '#0071A4',
  cyanDim: 'rgba(50,173,230,0.12)',
  gold: '#A05A00',
  goldDim: 'rgba(255,204,0,0.18)',
  danger: '#D70015',
  dangerDim: 'rgba(255,59,48,0.1)',
  violet: '#8944AB',
  violetDim: 'rgba(175,82,222,0.1)',
  ink: '0,0,0',
  stripe: '0,0,0',
  inset: 'rgba(118,118,128,0.12)',
  scrim: 'rgba(0,0,0,0.4)',
};

/** Light, dark or the phone's own, as picked in Settings. Following the phone, the app reloads when the phone switches. */
// Before the picker came back, the old theme setting was day or night (night by default); a phone that had picked day
// keeps it.
const legacyTheme = (startupPrefs as { theme?: string }).theme;
const chosen = startupPrefs.appearance ?? (legacyTheme === 'day' ? 'light' : 'system');
export const followsPhone = chosen === 'system';
export const startupScheme: 'light' | 'dark' = followsPhone
  ? Appearance.getColorScheme() === 'dark'
    ? 'dark'
    : 'light'
  : (chosen as 'light' | 'dark');
export const isDay = startupScheme === 'light';
export const colors = isDay ? LIGHT : DARK;
/** Both palettes, for the appearance previews in Settings. */
export const schemes = { light: LIGHT, dark: DARK };

/**
 * What used to be the dark stadium panels are ordinary grouped cards now, so their colours are the app's own. Kept as
 * a name so a score card reads the same in code.
 */
export const hero = {
  text: colors.text,
  muted: colors.muted,
  faint: colors.faint,
  accent: colors.accent,
  onAccent: colors.onAccent,
  cyan: colors.cyan,
  gold: colors.gold,
  danger: colors.danger,
  violet: colors.violet,
  line: colors.border,
  ink: (alpha: number) => `rgba(${colors.ink},${alpha})`,
  inset: colors.inset,
};

/** A card set inside a card (the score boxes, the Man of the Match): the raised grouped colour, no blur. */
export const glass = { backgroundColor: colors.surfaceHi, borderWidth: 0 } as object;

/** Grouped cards sit flat on the page, with no outline or shadow. */
export const edge = {};

/** The label colour at a given strength: faint tracks, lines, ghost words. */
export const ink = (alpha: number) => `rgba(${colors.ink},${alpha})`;

export const HERO_BG = colors.surface;

/** Kept for the places that fill with a gradient: each is one flat system colour now. */
export const gradients = {
  hero: [colors.surface, colors.surface, colors.surface] as const,
  accent: [colors.accent, colors.accent] as const,
  danger: [colors.danger, colors.danger] as const,
  glow: ['rgba(0,0,0,0)', 'rgba(0,0,0,0)'] as const,
};

/** Corner radii: Apple's cards are 10–16, buttons pill-shaped. */
export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 };
/** The 4-point grid; 16 is the side margin on iPhone. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

/**
 * A ball's chip, told apart by shape as well as colour: a four is outlined, a six filled, a wicket in red, an extra
 * dashed. No team colours, so a chip never looks like it belongs to a side.
 */
export const ballColors: Record<BallTone, { bg: string; fg: string; border?: string; dashed?: boolean }> = {
  dot: { bg: colors.surfaceHi, fg: colors.faint },
  run: { bg: ink(0.08), fg: colors.text },
  four: { bg: 'transparent', fg: colors.text, border: colors.text },
  six: { bg: colors.text, fg: colors.bg === '#000000' ? '#000000' : '#FFFFFF' },
  wicket: { bg: colors.danger, fg: isDay ? '#FFFFFF' : '#000000' },
  extra: { bg: 'transparent', fg: colors.muted, border: colors.muted, dashed: true },
};

/** Apple's system font: SF Pro on iPhone, iPad and Mac (the browser picks it up too), Roboto on Android. */
const SYSTEM = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
});
const weight = (fontWeight: '400' | '500' | '600' | '700' | '800') => ({ fontFamily: SYSTEM, fontWeight });

/** The system font at a weight; spread it into a style: { ...font.bold }. */
export const font = {
  regular: weight('400'),
  medium: weight('500'),
  semibold: weight('600'),
  bold: weight('700'),
  heavy: weight('800'),
  /** Headlines and big figures. */
  poster: weight('700'),
  posterBlack: weight('800'),
};

/**
 * Apple's text styles (Human Interface Guidelines › Typography): large title 34, title 28/22/20, headline and body 17,
 * callout 16, subhead 15, footnote 13, caption 12 and 11. Nothing goes below 11. Big scoreboard numbers cap how far
 * they grow with the phone's text size (`maxScale`), so a larger setting makes the words bigger without pushing the
 * score off the screen.
 */
export const type = {
  /** The live score. */
  display: { fontSize: 96, lineHeight: 104, ...font.posterBlack, fontVariant: ['tabular-nums' as const] },
  /** A score or big figure on a card. */
  score: { fontSize: 56, lineHeight: 60, ...font.posterBlack, fontVariant: ['tabular-nums' as const] },
  poster: { ...font.poster },
  largeTitle: { fontSize: 34, lineHeight: 41, ...font.bold },
  title: { fontSize: 28, lineHeight: 34, ...font.bold },
  title2: { fontSize: 22, lineHeight: 28, ...font.bold },
  title3: { fontSize: 20, lineHeight: 25, ...font.semibold },
  heading: { fontSize: 17, lineHeight: 22, ...font.semibold },
  body: { fontSize: 17, lineHeight: 22, ...font.regular },
  callout: { fontSize: 16, lineHeight: 21, ...font.regular },
  subhead: { fontSize: 15, lineHeight: 20, ...font.regular },
  footnote: { fontSize: 13, lineHeight: 18, ...font.regular },
  caption: { fontSize: 12, lineHeight: 16, ...font.regular },
  // Sentence case: the old all-caps, letter-spaced kicker read as shouting next to Apple's type.
  label: { fontSize: 13, ...font.semibold, letterSpacing: 0 },
  num: { fontVariant: ['tabular-nums' as const] },
};

/** How far a big number may grow with the phone's text size (1.3 = 130%); words grow without a cap. */
export const maxScale = { display: 1.15, score: 1.3, title: 1.6 };

/**
 * A side's own colour, apart from the app's green, for its crest, buttons and highlights. `ink` is the colour as text,
 * readable in light or dark.
 */
export type TeamTheme = {
  label: string;
  accent: string;
  onAccent: string;
  ink: string;
  hero: readonly [string, string, string];
  soft: string;
  glow: readonly [string, string];
  card: string;
  line: string;
  /** The colour its floods are made from, when its accent is too light for white type on it. */
  flood?: string;
  /** Its kit: the heritage look its own pages wear (see Kit). */
  kit?: Kit;
};
/**
 * A side's kit, after a heritage football shirt: a deep base (a midnight navy, a black-plum), antique gold for the trim
 * and the ornament, and one deep note of its own. Its pages wear the base as the flood, the gold as the type and a
 * wallpaper behind (tiles for one side, damask for the other), so the two read apart by hue and by pattern.
 */
export type Kit = {
  /** The base, top and foot of the flood. */
  base: [string, string];
  /** The antique gold of the ornament. */
  gold: string;
  /** A paler gold for big type on the base (well past 4.5:1 on it). */
  type: string;
  /** Its one deep note. */
  note: string;
  /** The base taken light enough to lead type and data on a light page. */
  lead: string;
  wall: 'tiles' | 'damask';
};
const tint = (rgb: string, a: number) => `rgba(${rgb},${a})`;
function theme(
  label: string,
  accent: [light: string, dark: string],
  rgb: string,
  ink: [light: string, dark: string],
  { onAccent = '#FFFFFF', flood, kit }: { onAccent?: string; flood?: string; kit?: Kit } = {},
): TeamTheme {
  return {
    label,
    accent: isDay ? accent[0] : accent[1],
    onAccent,
    ink: isDay ? ink[0] : ink[1],
    hero: gradients.hero,
    soft: tint(rgb, 0.16),
    glow: gradients.glow,
    card: colors.surface,
    line: tint(rgb, 0.35),
    flood,
    kit,
  };
}
const TEAM_THEMES: Record<string, TeamTheme> = {
  // Lightning and a crown: an electric blue against a deep royal purple with gold. One bright and one deep, so they
  // part by lightness as well as hue, and both read on light and dark.
  /** Copan Strikers: Lightning, an electric blue. */
  'copan strikers': theme('Strikers', ['#0F8BE8', '#3DAEFF'], '61,174,255', ['#0864B0', '#7CC8FF'], {
    // Midnight navy and antique gold, the electric blue kept as the spark in the bolt. Tiled wallpaper.
    kit: { base: isDay ? ['#1A2B55', '#0A1430'] : ['#14224A', '#050B1C'], gold: '#C9A45C', type: '#E8CB8A', note: '#3DAEFF', lead: '#22407F', wall: 'tiles' },
  }),
  /** Copan Royals: Royal purple, with the gold of its crest. */
  'copan royals': theme('Royals', ['#5B2A86', '#A57BD6'], '165,123,214', ['#5B2A86', '#C9A8F0'], {
    flood: '#5B2A86',
    // Black-plum and antique gold with a wine note, the purple of its crest gone deep. Baroque damask.
    kit: { base: isDay ? ['#2A1838', '#0E0816'] : ['#22132E', '#07040B'], gold: '#C9A45C', type: '#E8CB8A', note: '#7A2338', lead: '#562F78', wall: 'damask' },
  }),
};
/** A side's kit, if it has one. */
export const kitOf = (name?: string | null): Kit | undefined => TEAM_THEMES[(name ?? '').trim().toLowerCase()]?.kit;
/**
 * A side's theme as its own pages wear it: with a kit, the kit over everything below the hero too. The deep base leads
 * (navy, plum) for headings, highlights and the data, the gold edges the cards and warms the haze; after dark, where a
 * deep base would vanish on black, the pale gold leads. Without a kit, its plain theme. Only for the side's own pages:
 * everywhere else (series race, scorecards) its bright accent keeps the two sides apart.
 */
export const pageTheme = (name?: string | null): TeamTheme | null => {
  const t = ownTeamTheme(name);
  if (!t?.kit) return t ?? null;
  const k = t.kit;
  const lead = isDay ? k.lead : k.type;
  return {
    ...t,
    accent: lead,
    onAccent: isDay ? k.type : k.base[1],
    ink: lead,
    soft: isDay ? 'rgba(201,164,92,0.16)' : 'rgba(232,203,138,0.14)',
    line: 'rgba(201,164,92,0.5)',
    glow: isDay ? ['rgba(201,164,92,0.12)', 'rgba(201,164,92,0)'] : ['rgba(201,164,92,0.10)', 'rgba(201,164,92,0)'],
  };
};
/** A side's own theme, if it has one. */
export const ownTeamTheme = (name?: string | null): TeamTheme | undefined => TEAM_THEMES[(name ?? '').trim().toLowerCase()];
/** A side's own theme; any other side (a one-off XI) plays in the app's own. */
export const teamTheme = (name?: string | null): TeamTheme =>
  ownTeamTheme(name) ?? {
    label: 'Crease',
    accent: colors.accent,
    onAccent: colors.onAccent,
    ink: colors.accentInk,
    hero: gradients.hero,
    soft: colors.accentDim,
    glow: gradients.glow,
    card: colors.surface,
    line: colors.border,
  };

// ─── Floods: a side's colour as a full-bleed wash ─────────────────────────────
// Colour rules (see docs/design-2026.md): white type always sits on a flood, so every flood colour is taken deep enough
// for white to read (3:1 or better, the large-text bar); two sides share a flood only when their hues sit near each
// other on the wheel (analogous colours blend; complementary ones, like blue into gold, turn muddy in the middle), else
// the side that leads wears it alone, its colour into a deeper shade of the same hue.

/** The app's own flood, a pitch green deep enough for white type, for a side without colours of its own. */
// Each flood has a light and a dark token, as every other colour does. In dark mode the hero sits on a black page, so
// its colour is taken deeper and a little quieter (Apple's dark materials), and runs into a near-black of its hue
// rather than glowing against the black: still deep enough for white type, never brighter than the content on it.
export const FIELD: [string, string] = isDay ? ['#2E9E4F', '#0B5A2A'] : ['#1F7A3A', '#06301A'];
/** Honours: the Awards flood, a gold deep enough for white type. */
export const GOLD_FLOOD: [string, string] = isDay ? ['#C98A0C', '#6B4200'] : ['#9A6A0A', '#3A2400'];

const rgbOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const isHex = (c: string) => /^#[0-9a-f]{6}$/i.test(c);
const toHex = (r: number, g: number, b: number) => `#${((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1)}`;
const luminance = (hex: string) => {
  const [r, g, b] = rgbOf(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const hueOf = (hex: string) => {
  const [r, g, b] = rgbOf(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (!d) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

/** A colour taken toward black by a share (0.4 = 40% darker), keeping its hue. */
export const shade = (hex: string, by = 0.42) => {
  if (!isHex(hex)) return hex;
  const [r, g, b] = rgbOf(hex);
  return toHex(r * (1 - by), g * (1 - by), b * (1 - by));
};

/** A colour taken toward white by a share (0.8 = a pale pastel), keeping its hue. */
export const tintToward = (hex: string, by: number, to = '#FFFFFF') => {
  if (!isHex(hex) || !isHex(to)) return hex;
  const [r, g, b] = rgbOf(hex);
  const [R, G, B] = rgbOf(to);
  return toHex(r + (R - r) * by, g + (G - g) * by, b + (B - b) * by);
};

/** The colour, deepened step by step until white type on it passes 3:1. */
export const forWhite = (hex: string) => {
  if (!isHex(hex)) return hex;
  let c = hex;
  for (let i = 0; i < 10 && 1.05 / (luminance(c) + 0.05) < 3; i++) c = shade(c, 0.1);
  return c;
};

/** A flood's dark-mode token: the same hues, a step deeper and quieter, the far end near black. */
const desat = (hex: string, by: number) => {
  const [r, g, b] = rgbOf(hex);
  const l = 0.3 * r + 0.59 * g + 0.11 * b;
  return toHex(r + (l - r) * by, g + (l - g) * by, b + (l - b) * by);
};
const night = ([a, b]: [string, string]): [string, string] => (isDay ? [a, b] : [desat(shade(a, 0.2), 0.05), desat(shade(b, 0.62), 0.08)]);

/** One side's flood: its colour into a deeper shade of it, or the pitch. */
export const sideTint = (name?: string | null): [string, string] => {
  const t = ownTeamTheme(name);
  if (t?.kit) return t.kit.base;
  const c = t?.flood ?? t?.accent;
  return c ? night([forWhite(c), shade(forWhite(c), 0.45)]) : FIELD;
};

/** Two sides' flood, the first side's colour first; one side's alone when the two hues would clash. */
export const pairTint = (a?: string | null, b?: string | null): [string, string] => {
  const ca = ownTeamTheme(a)?.flood ?? ownTeamTheme(a)?.accent;
  const cb = ownTeamTheme(b)?.flood ?? ownTeamTheme(b)?.accent;
  if (!ca && !cb) return FIELD;
  if (!ca || !cb) return sideTint(ca ? a : b);
  const gap = Math.abs(hueOf(ca) - hueOf(cb));
  if (Math.min(gap, 360 - gap) > 100) return sideTint(a);
  return night([forWhite(ca), forWhite(cb)]);
};
