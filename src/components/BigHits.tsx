import { Icon } from './Icon.tsx';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { BigHit } from '../engine/records.ts';
import { colors, font, ink, space, type } from '../theme.ts';
import { PlayerAvatar } from './Avatar.tsx';
import { PressableScale, SectionLabel, Card, usePageTone } from './ui.tsx';

const SHOWN = 5;

/**
 * Whom this batter has hit boundaries off: each bowler, how long they've faced them, and the sixes and fours big on
 * the right. Tapping a row opens the whole duel. Long lists show the top few.
 */
export function BigHits({ hits, first, limit = SHOWN }: { hits: BigHit[]; first: string; limit?: number }) {
  const [all, setAll] = useState(false);
  const tone = usePageTone();
  if (!hits.length) return null;
  const shown = all ? hits : hits.slice(0, limit);
  const sixes = hits.reduce((n, h) => n + h.sixes, 0);
  const fours = hits.reduce((n, h) => n + h.fours, 0);
  // Sixes in the page's side colour (purple without one), fours in the label grey: apart whatever the side's colour.
  const six = tone?.accent ?? colors.violet;
  const sixInk = tone?.ink ?? colors.violet;
  const four = ink(0.45);
  return (
    <>
      <SectionLabel sub="by bowler">Big hits</SectionLabel>
      <Card style={{ padding: 0 }}>
        <View style={styles.totals} accessibilityLabel={`${first} has hit ${sixes} sixes and ${fours} fours`}>
          <View style={styles.total}>
            <View style={[styles.dot, { backgroundColor: six }]} />
            <Text style={styles.totalNum}>{sixes}</Text>
            <Text style={styles.totalLabel}>sixes</Text>
          </View>
          <View style={styles.total}>
            <View style={[styles.dot, { backgroundColor: four }]} />
            <Text style={styles.totalNum}>{fours}</Text>
            <Text style={styles.totalLabel}>fours</Text>
          </View>
        </View>
        {shown.map((h) => (
          <PressableScale
            key={h.bowlerKey}
            scaleTo={0.98}
            onPress={() => router.push({ pathname: '/rivalry', params: { bat: h.batterKey, bowl: h.bowlerKey } })}
            style={[styles.row, styles.border]}
            accessibilityLabel={`${first} hit ${h.sixes} sixes and ${h.fours} fours off ${h.bowler}, in ${h.balls} balls over ${h.matches} match${h.matches === 1 ? '' : 'es'}`}
          >
            <PlayerAvatar name={h.bowler} size={36} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={styles.name} numberOfLines={1}>
                {h.bowler}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {h.balls} balls · {h.matches} match{h.matches === 1 ? '' : 'es'}
              </Text>
            </View>
            <View style={styles.count}>
              <Text style={[styles.countValue, { color: h.sixes ? sixInk : colors.faint }]}>{h.sixes}</Text>
              <Text style={styles.countLabel}>6s</Text>
            </View>
            <View style={styles.count}>
              <Text style={[styles.countValue, { color: h.fours ? colors.text : colors.faint }]}>{h.fours}</Text>
              <Text style={styles.countLabel}>4s</Text>
            </View>
            <Icon name="chevron-forward" size={14} color={colors.faint} />
          </PressableScale>
        ))}
        {hits.length > limit && (
          <PressableScale scaleTo={0.98} onPress={() => setAll(!all)} style={[styles.more, styles.border]} accessibilityLabel={all ? 'Show fewer' : `Show all ${hits.length} bowlers`}>
            <Text style={styles.moreText}>{all ? 'Show fewer' : `All ${hits.length}`}</Text>
            <Icon name={all ? 'chevron-up' : 'chevron-down'} size={14} color={colors.muted} />
          </PressableScale>
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  totals: { flexDirection: 'row', gap: space.xl, paddingHorizontal: space.lg, paddingVertical: space.md },
  total: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  totalNum: { color: colors.text, fontSize: 28, lineHeight: 34, ...font.heavy, letterSpacing: -0.8, ...type.num },
  totalLabel: { color: colors.faint, fontSize: 13, ...font.semibold },
  dot: { width: 8, height: 8, borderRadius: 4, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  border: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  name: { color: colors.text, fontSize: 15, ...font.semibold },
  sub: { color: colors.muted, fontSize: 13, ...font.medium },
  count: { width: 30, alignItems: 'center' },
  countValue: { fontSize: 20, lineHeight: 24, ...font.heavy, ...type.num },
  countLabel: { color: colors.faint, fontSize: 11, ...font.semibold },
  more: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, minHeight: 44 },
  moreText: { color: colors.muted, fontSize: 13, ...font.semibold },
});
