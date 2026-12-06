import { Icon } from './Icon.tsx';
import type { ReactNode } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { photoFor } from '../engine/photos.ts';
import { displayName } from '../engine/stats.ts';
import { usePhotos } from '../store/sync.tsx';
import { colors, font } from '../theme.ts';
import { PlayerPhoto, usePhotoKind } from './MomAward.tsx';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** A round photo, or the person's initials when there's no photo. */
export function Avatar({ photo, name, size }: { photo?: string | null; name: string; size: number }) {
  // Cut-out photos are see-through around the person: they sit on the same disc as the initials.
  if (photo) return <Image source={{ uri: photo }} style={[styles.initials, { width: size, height: size, borderRadius: size / 2 }]} accessibilityIgnoresInvertColors />;
  return (
    <View style={[styles.initials, { width: size, height: size, borderRadius: size / 2 }]}>
      {name ? <Text style={[styles.initialsText, { fontSize: size * 0.38 }]}>{initials(name)}</Text> : <Icon name="person" size={size * 0.5} color={colors.muted} />}
    </View>
  );
}

const styles = StyleSheet.create({
  initials: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.border },
  initialsText: { color: colors.text, ...font.posterBlack },
});

/** A squad player's photo from the club, or their initials. */
export function PlayerAvatar({ name, size }: { name: string; size: number }) {
  const photos = usePhotos();
  return <Avatar photo={photoFor(photos, name)} name={displayName(name)} size={size} />;
}

/**
 * A player standing free on a coloured page, for the big places (the top of Me, a player's page, a face-off): their
 * photo as a cut-out, feet at the foot of the box, rather than a disc. A photo that still has its background melts away
 * at its edges instead. Without a photo, or off the web (where the picture can't be masked), `fallback` is shown.
 */
export function PlayerFigure({ photo, width, height, fallback }: { photo?: string | null; width: number; height: number; fallback: ReactNode }) {
  // Only a true cut-out stands free; a photo with its background (a square selfie, a drawn avatar) would read as a
  // dark box melting at the edges, so it takes the clean ring instead.
  const kind = usePhotoKind(photo);
  if (!photo || Platform.OS !== 'web' || kind !== 'cutout') return <>{fallback}</>;
  return (
    <View style={{ width, height }}>
      <PlayerPhoto uri={photo} />
    </View>
  );
}
