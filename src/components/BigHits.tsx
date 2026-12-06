import { Icon } from './Icon.tsx';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { BigHit } from '../engine/records.ts';
import { colors, font, space, type } from '../theme.ts';
import { PlayerAvatar } from './Avatar.tsx';
import { PressableScale, SectionLabel, usePageTone } from './ui.tsx';

const SHOWN = 5;

/**
 * Whom this batter has hit boundaries off, as a bento of bowlers. Their favourite target leads on a wide tile (the
 * bowler, the sixes and fours big, how often one came); the rest follow two to a row, each tile its rank, the bowler
 * and their sixes as the one big number with the fours beside it. No bars: the numbers carry it. Tapping any tile
 * opens the whole duel; long lists show the top few.
 */
export function BigHits({ hits, first, limit = SHOWN }: { hits: BigHit[]; first: string; limit?: number }) {
  const [all, setAll] = useState(false);
  const tone = usePageTone();
  if (!hits.length) return null;
  const sixes = hits.reduce((n, h) => n + h.sixes, 0);
  const fours = hits.reduce((n, h) => n + h.fours, 0);
  // One hue: the sixes, the headline, in the page's colour (purple without one); the rest in plain ink.
  const sixInk = tone?.ink ?? colors.violet;
  const [top, ...rest] = hits;
  const lead = top!;
  const shown = all ? rest : rest.slice(0, Math.max(0, limit - 1));
  const open = (h: BigHit) => router.push({ pathname: '/rivalry', params: { bat: h.batterKey, bowl: h.bowlerKey } });
  const hitsOf = (h: BigHit) => h.sixes + h.fours;
  const every = hitsOf(lead) ? Math.round(lead.balls / hitsOf(lead)) : 0;
  const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);
  return (
    <>
      <SectionLabel
        sub="by bowler"
        right={
          <Text style={styles.totals} accessibilityLabel={`${first} has hit ${sixes} sixes and ${fours} fours`}>
            <Text style={[styles.totalNum, { color: sixInk }]}>{sixes}</Text> × 6 <Text style={styles.totalNum}>{fours}</Text> × 4
          </Text>
        }
      >
        Big hits
      </SectionLabel>
      <View style={styles.bento}>
        <PressableScale
          scaleTo={0.98}
          onPress={() => open(lead)}
          style={styles.lead}
          accessibilityLabel={`Favourite target: ${lead.bowler}. ${lead.sixes} sixes and ${lead.fours} fours in ${lead.balls} balls`}
        >
          <View style={styles.leadTop}>
            <PlayerAvatar name={lead.bowler} size={56} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={[styles.eyebrow, { color: sixInk }]}>FAVOURITE TARGET</Text>
              <Text style={styles.leadName} numberOfLines={1}>
                {lead.bowler}
              </Text>
            </View>
            <Icon name="chevron-forward" size={16} color={colors.faint} />
          </View>
          <View style={styles.leadNums}>
            <View style={styles.leadNum}>
              <Text style={[styles.leadValue, { color: sixInk }]}>{lead.sixes}</Text>
              <Text style={styles.leadLabel}>{plural(lead.sixes, 'six', 'sixes')}</Text>
            </View>
            <View style={styles.rule} />
            <View style={styles.leadNum}>
              <Text style={styles.leadValue}>{lead.fours}</Text>
              <Text style={styles.leadLabel}>{plural(lead.fours, 'four')}</Text>
            </View>
            <View style={styles.rule} />
            <View style={styles.leadNum}>
              <Text style={styles.leadValue}>{every || lead.balls}</Text>
              <Text style={styles.leadLabel}>{every ? 'balls a hit' : 'balls'}</Text>
            </View>
          </View>
        </PressableScale>
        <View style={styles.grid}>
          {shown.map((h, i) => (
            <PressableScale
              key={h.bowlerKey}
              scaleTo={0.97}
              onPress={() => open(h)}
              wrapStyle={styles.cell}
              style={styles.tile}
              accessibilityLabel={`${first} hit ${h.sixes} sixes and ${h.fours} fours off ${h.bowler}, in ${h.balls} balls over ${h.matches} ${plural(h.matches, 'match', 'matches')}`}
            >
              <View style={styles.tileTop}>
                <PlayerAvatar name={h.bowler} size={36} />
                <Text style={styles.rank}>{i + 2}</Text>
              </View>
              <Text style={styles.name} numberOfLines={1}>
                {h.bowler}
              </Text>
              <View style={styles.tileNums}>
                <Text style={[styles.tileSix, { color: h.sixes ? sixInk : colors.faint }]}>{h.sixes}</Text>
                <Text style={styles.tileUnit}>{plural(h.sixes, 'six', 'sixes')}</Text>
                <Text style={styles.tileFour}>
                  {h.fours} {plural(h.fours, 'four')}
                </Text>
              </View>
            </PressableScale>
          ))}
        </View>
        {rest.length > limit - 1 && (
          <PressableScale scaleTo={0.97} onPress={() => setAll(!all)} style={styles.more} accessibilityLabel={all ? 'Show fewer' : `Show all ${hits.length} bowlers`}>
            <Text style={styles.moreText}>{all ? 'Show fewer' : `All ${hits.length} bowlers`}</Text>
            <Icon name={all ? 'chevron-up' : 'chevron-down'} size={14} color={colors.muted} />
          </PressableScale>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  totals: { color: colors.faint, fontSize: 13, ...font.semibold },
  totalNum: { color: colors.text, fontSize: 15, ...font.heavy, ...type.num },
  bento: { gap: space.md },
  lead: { backgroundColor: colors.surface, borderRadius: 24, padding: space.lg, gap: space.lg },
  leadTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  eyebrow: { fontSize: 11, letterSpacing: 0.8, ...font.bold },
  leadName: { color: colors.text, fontSize: 22, lineHeight: 26, letterSpacing: -0.5, ...font.heavy },
  leadNums: { flexDirection: 'row', alignItems: 'center' },
  leadNum: { flex: 1, alignItems: 'center' },
  rule: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: colors.border },
  leadValue: { color: colors.text, fontSize: 36, lineHeight: 40, letterSpacing: -1.2, ...font.heavy, ...type.num },
  leadLabel: { color: colors.muted, fontSize: 13, ...font.semibold },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  cell: { flexBasis: '47%', flexGrow: 1 },
  tile: { backgroundColor: colors.surface, borderRadius: 20, padding: space.md, gap: 8 },
  tileTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  rank: { color: colors.faint, fontSize: 13, ...font.bold, ...type.num },
  name: { color: colors.text, fontSize: 15, ...font.semibold },
  tileNums: { flexDirection: 'row', alignItems: 'baseline', gap: 4, flexWrap: 'wrap' },
  tileSix: { fontSize: 28, lineHeight: 32, letterSpacing: -0.8, ...font.heavy, ...type.num },
  tileUnit: { color: colors.muted, fontSize: 13, ...font.semibold },
  tileFour: { color: colors.faint, fontSize: 13, marginLeft: 'auto', ...font.semibold, ...type.num },
  more: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: 22, backgroundColor: 'rgba(120,120,128,0.12)' },
  moreText: { color: colors.muted, fontSize: 14, ...font.semibold },
});
