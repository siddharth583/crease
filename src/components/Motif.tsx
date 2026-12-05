import { useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';

// Crease's texture: Indian patterns drawn as fine repeating line work, laid faintly over colour so a page feels made,
// not printed. Each part of the app has its own, so a place has a character you feel without reading it:
// - jaali: the Mughal stone lattice (eight-point stars joined by crosses), as at Fatehpur Sikri. Home.
// - leheriya: Rajasthan's tie-dyed waves, running on the slant. The stats pages: numbers in motion.
// - ajrakh: the Kutch block print, a star in a medallion with rosettes at its corners. Teams and honours.
// - bandhani: Gujarat's tie-dye, dots knotted in fours round a centre. A person: player pages, Me.
// - kolam: the threshold drawing of South India, loops woven round a grid of dots. The match itself: toss, live,
//   scorecard; and the quiet places (error screens).
// - buta: the paisley of Kashmir shawls. Series: a long story told in one motif repeated.
// Always faint (a tenth of the colour or less) and always behind content: texture, never decoration to read.

export type MotifKind = 'jaali' | 'leheriya' | 'ajrakh' | 'bandhani' | 'kolam' | 'buta';

const TILE: Record<MotifKind, number> = { jaali: 40, leheriya: 24, ajrakh: 36, bandhani: 24, kolam: 28, buta: 32 };
/** How strong each one is drawn against the others, so all of them feel equally quiet: filled shapes weigh more than lines. */
const WEIGHT: Record<MotifKind, number> = { jaali: 1, leheriya: 0.9, ajrakh: 0.55, bandhani: 1.5, kolam: 1, buta: 1.1 };

function tile(kind: MotifKind, color: string) {
  if (kind === 'jaali')
    return (
      <Path
        d="M10 10 H30 V30 H10 Z M20 5.86 L34.14 20 L20 34.14 L5.86 20 Z M20 0 V5.86 M20 34.14 V40 M0 20 H5.86 M34.14 20 H40 M0 4 L4 0 M36 0 L40 4 M40 36 L36 40 M4 40 L0 36"
        stroke={color}
        strokeWidth={1}
        fill="none"
        strokeLinejoin="round"
      />
    );
  if (kind === 'leheriya')
    return <Path d="M-2 6 Q4 0 10 6 T22 6 T34 6 M-2 18 Q4 12 10 18 T22 18 T34 18" stroke={color} strokeWidth={1.4} fill="none" />;
  if (kind === 'bandhani')
    return (
      <>
        {[
          [6, 6],
          [18, 18],
        ].map(([x, y]) => (
          <Path key={`${x}${y}`} d={`M${x} ${y - 3} h0.01 M${x + 3} ${y} h0.01 M${x} ${y + 3} h0.01 M${x - 3} ${y} h0.01`} stroke={color} strokeWidth={1.8} strokeLinecap="round" />
        ))}
        <Circle cx={6} cy={6} r={0.8} fill={color} />
        <Circle cx={18} cy={18} r={0.8} fill={color} />
      </>
    );
  if (kind === 'buta')
    return (
      <>
        <Path d="M16 25 C9 25 8 15 14 11 C18 8.5 22.5 10 22.5 14 C22.5 16.5 20 17.2 18.8 15.6 C18 14.4 19 13.2 20 13.6 M16 21 C13 21 12.6 17 15 15.4" stroke={color} strokeWidth={1} fill="none" strokeLinecap="round" />
        <Circle cx={0} cy={0} r={1.2} fill={color} />
        <Circle cx={32} cy={0} r={1.2} fill={color} />
        <Circle cx={0} cy={32} r={1.2} fill={color} />
        <Circle cx={32} cy={32} r={1.2} fill={color} />
      </>
    );
  if (kind === 'ajrakh')
    return (
      <>
        <Path d="M18 7 L21 14 L29 11 L24 18 L29 25 L21 22 L18 29 L15 22 L7 25 L12 18 L7 11 L15 14 Z" fill={color} />
        <Circle cx={18} cy={18} r={2.4} fill="none" stroke={color} strokeWidth={1} />
        {[
          [0, 0],
          [36, 0],
          [0, 36],
          [36, 36],
        ].map(([x, y]) => (
          <Circle key={`${x}${y}`} cx={x} cy={y} r={5} fill="none" stroke={color} strokeWidth={1} />
        ))}
      </>
    );
  return (
    <>
      <Path d="M0 14 Q7 0 14 14 T28 14 M14 0 Q28 7 14 14 T14 28" stroke={color} strokeWidth={1} fill="none" />
      {[
        [7, 7],
        [21, 7],
        [7, 21],
        [21, 21],
      ].map(([x, y]) => (
        <Circle key={`${x}${y}`} cx={x} cy={y} r={1.3} fill={color} />
      ))}
    </>
  );
}

/** A pattern filling its parent, behind everything (it takes no taps). */
export function Motif({ kind = 'jaali', color = '#FFFFFF', opacity = 0.08, scale = 1, style }: { kind?: MotifKind; color?: string; opacity?: number; scale?: number; style?: StyleProp<ViewStyle> }) {
  const id = `m${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const size = TILE[kind];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: opacity * WEIGHT[kind] }, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} patternUnits="userSpaceOnUse" width={size * scale} height={size * scale} viewBox={`0 0 ${size} ${size}`} patternTransform={kind === 'leheriya' ? 'rotate(-30)' : undefined}>
            {tile(kind, color)}
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
