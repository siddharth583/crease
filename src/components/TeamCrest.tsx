import { LinearGradient } from 'expo-linear-gradient';
import { useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { teamLogoSvg } from '../engine/teamLogos.ts';
import { font, isDay, ownTeamTheme } from '../theme.ts';

// A side's badge: its initials on a shield in its own colours. The club's two sides wear their themes (Thunder blue,
// Royal gold); any other side gets a colour of its own from its name, so every team is recognisable at a glance.

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export type Crest = { from: string; to: string; ink: string; ring: string };

/** The colours a side wears: its theme, or a steady colour made from its name. */
export function crestOf(name: string): Crest {
  const own = ownTeamTheme(name);
  if (own) return { from: own.accent, to: own.hero[0], ink: own.onAccent, ring: own.accent };
  const h = hash(name.trim().toLowerCase()) % 360;
  return { from: `hsl(${h},82%,62%)`, to: `hsl(${(h + 24) % 360},70%,38%)`, ink: '#0A0D06', ring: `hsl(${h},82%,62%)` };
}

const initials = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[words.length - 1][0]).toUpperCase();
};

/** The badge: a squircle shield with a slanted shine, the side's initials in heavy type. */
export function TeamCrest({ name, size = 44 }: { name: string; size?: number }) {
  // Each copy on a page gets its own gradient ids, so they don't mix.
  const id = `t${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const logo = teamLogoSvg(name, size, id);
  if (logo) return <SvgXml xml={logo} width={size} height={size} accessibilityLabel={name} />;
  const c = crestOf(name);
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={name}>
      <LinearGradient colors={[c.from, c.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.shield, { borderRadius: size * 0.32, borderBottomLeftRadius: size * 0.5, borderBottomRightRadius: size * 0.5 }]}>
        <View style={[styles.shine, { width: size * 0.5, height: size * 1.6, left: size * 0.05, top: -size * 0.3 }]} />
        <Text style={[styles.text, { color: c.ink, fontSize: size * 0.4, letterSpacing: -size * 0.02 }]}>{initials(name)}</Text>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  shield: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  shine: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.16)', transform: [{ rotate: '24deg' }] },
  text: { ...font.posterBlack },
});

/**
 * A soft wash of a colour fading across its parent from one corner: what marks a card as a side's (or a winner's)
 * where a coloured stripe along its edge used to. Fills the parent, behind its content. It fades out in its own hue
 * on an eased curve (never through a grey), so it melts into the card rather than leaving a muddy edge.
 */
/** The same hue made clear and bright (HSL lightness ~58%, saturation lifted): a deep ink at low strength over a light
 *  card reads mauve-grey, while its bright twin stays clean. Dark mode keeps the colour as it is. */
function vivid(hex: string): string {
  if (!isDay) return hex;
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const l0 = (max + min) / 2;
  const s0 = d ? d / (1 - Math.abs(2 * l0 - 1)) : 0;
  const sat = Math.min(1, s0 * 1.2), l = 0.58;
  const c = (1 - Math.abs(2 * l - 1)) * sat, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r1, g1, b1].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}

export function TeamWash({ color, strength = 0.18 }: { color: string; strength?: number }) {
  const c = /^#[0-9a-f]{6}$/i.test(color) ? vivid(color) : null;
  const stops: [string, string, ...string[]] = c ? [c, `${c}B3`, `${c}4D`, `${c}00`] : [color, 'transparent'];
  return (
    <LinearGradient
      pointerEvents="none"
      colors={stops}
      locations={c ? [0, 0.3, 0.62, 1] : undefined}
      start={{ x: 0, y: 0 }}
      end={{ x: 0.9, y: 1 }}
      style={[StyleSheet.absoluteFill, { opacity: strength * (c ? 1.25 : 1) }]}
    />
  );
}
