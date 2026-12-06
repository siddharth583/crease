import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Mask, Path, Pattern, Rect, Stop } from 'react-native-svg';
import type { Kit } from '../theme.ts';

// A side's wallpaper, after the walls heritage shirts are shot against: antique gold line work on the kit's deep base,
// laid as a repeat so it reads as a printed paper rather than a drawing. Two repeats, so the sides part at a glance:
// - tiles (Strikers): a grid of squares, every other one a shade lighter, each holding an emblem of its own: the bolt
//   in a medallion, the ball and its seam, the stumps under an arch, crossed bats.
// - damask (Royals): the crown inside a laurel wreath over acanthus scrolls and a fleur, between fluted columns.
// It holds full strength behind the hero and gives way above the flood's fade, so nothing sits in the wash.

const f = (n: number) => Math.round(n * 10) / 10;

/** An almond leaf, 13 long, pointing up from its stalk at the origin. */
const LEAF = 'M0 0 Q4.6 -6.5 0 -14 Q-4.6 -6.5 0 0 Z';

/** One side of the wreath: leaves along an arc round (cx, cy), from the foot up. */
function wreathSide(cx: number, cy: number, r: number, side: 1 | -1) {
  return Array.from({ length: 9 }, (_, i) => {
    const th = ((18 + i * 16) * Math.PI) / 180;
    const x = cx - side * r * Math.sin(th);
    const y = cy + r * Math.cos(th);
    // Along the arc, leaning out a touch so the wreath opens like a real one.
    const deg = -side * ((th * 180) / Math.PI) - side * 18;
    return `translate(${f(x)} ${f(y)}) rotate(${f(deg)})`;
  });
}

function Tiles({ gold }: { gold: string }) {
  const S = 96; // a square
  const emblem = (x: number, y: number, which: number) => {
    const t = `translate(${x} ${y})`;
    switch (which) {
      case 0: // the bolt in a medallion
        return (
          <G transform={t}>
            <Circle cx={48} cy={48} r={30} fill="none" stroke={gold} strokeWidth={2.4} />
            <Circle cx={48} cy={48} r={25} fill="none" stroke={gold} strokeWidth={1} />
            <Path d="M53 24 L35 52 L46 52 L41 73 L61 43 L50 43 L56 24 Z" fill={gold} />
          </G>
        );
      case 1: // the ball and its seam
        return (
          <G transform={t}>
            <Circle cx={48} cy={48} r={28} fill="none" stroke={gold} strokeWidth={2.4} />
            <Path d="M42 21 Q35 48 42 75 M54 21 Q61 48 54 75" fill="none" stroke={gold} strokeWidth={2} />
            <Path
              d={Array.from({ length: 7 }, (_, i) => {
                const y = 28 + i * 6.6;
                const k = Math.abs(i - 3) * 1.1;
                return `M${f(33 + k)} ${f(y)} l4 1.4 M${f(63 - k)} ${f(y)} l-4 1.4`;
              }).join(' ')}
              stroke={gold}
              strokeWidth={1.4}
            />
          </G>
        );
      case 2: // the stumps under an arch
        return (
          <G transform={t}>
            <Path d="M22 76 V44 A26 26 0 0 1 74 44 V76 Z" fill="none" stroke={gold} strokeWidth={2.4} />
            <Path d="M18 76 H78" stroke={gold} strokeWidth={2.4} />
            <Rect x={35} y={40} width={5} height={33} rx={2} fill={gold} />
            <Rect x={45.5} y={40} width={5} height={33} rx={2} fill={gold} />
            <Rect x={56} y={40} width={5} height={33} rx={2} fill={gold} />
            <Path d="M34 36 H47 M49 36 H62" stroke={gold} strokeWidth={2.4} strokeLinecap="round" />
          </G>
        );
      default: // crossed bats over a ball
        return (
          <G transform={t}>
            {[-34, 34].map((r) => (
              <G key={r} transform={`rotate(${r} 48 46)`}>
                <Rect x={46.5} y={14} width={3} height={14} rx={1.5} fill={gold} />
                <Path d="M43 28 H53 V68 Q53 74 48 74 Q43 74 43 68 Z" fill="none" stroke={gold} strokeWidth={2.2} />
              </G>
            ))}
            <Circle cx={48} cy={80} r={5.5} fill={gold} />
          </G>
        );
    }
  };
  return (
    <>
      {/* The lighter squares, on the diagonal. */}
      <Rect x={0} y={0} width={S} height={S} fill={gold} opacity={0.22} />
      <Rect x={S} y={S} width={S} height={S} fill={gold} opacity={0.22} />
      {/* The grout and a keyline inside each square. */}
      <Path d={`M0 0.5 H${2 * S} M0 ${S + 0.5} H${2 * S} M0.5 0 V${2 * S} M${S + 0.5} 0 V${2 * S}`} stroke={gold} strokeWidth={1.4} />
      {[0, S].flatMap((x) => [0, S].map((y) => <Rect key={`${x}${y}`} x={x + 7} y={y + 7} width={S - 14} height={S - 14} fill="none" stroke={gold} strokeWidth={0.8} />))}
      {emblem(0, 0, 0)}
      {emblem(S, 0, 1)}
      {emblem(0, S, 2)}
      {emblem(S, S, 3)}
    </>
  );
}

function Damask({ gold }: { gold: string }) {
  const W = 200;
  const H = 260;
  const cx = W / 2;
  const scroll = 'M100 150 C92 160 70 156 64 170 C59 183 74 192 82 183 C87 176 80 169 75 175';
  const scroll2 = 'M100 214 C90 210 76 216 74 228 C73 238 85 240 88 232';
  // A column, centred on x: base, fluted shaft, and a capital with its two volutes.
  const column = (x: number) => (
    <G transform={`translate(${x} 0)`}>
      <Rect x={-15} y={10} width={30} height={6} fill={gold} />
      <Path d="M-15 16 Q-15 30 -6 30 H6 Q15 30 15 16" fill="none" stroke={gold} strokeWidth={2} />
      <Circle cx={-14} cy={23} r={4.5} fill="none" stroke={gold} strokeWidth={1.8} />
      <Circle cx={14} cy={23} r={4.5} fill="none" stroke={gold} strokeWidth={1.8} />
      <Path d="M-10 32 V236 M10 32 V236" stroke={gold} strokeWidth={2} />
      <Path d="M-5 36 V232 M0 36 V232 M5 36 V232" stroke={gold} strokeWidth={0.9} />
      <Rect x={-14} y={238} width={28} height={5} fill={gold} />
      <Rect x={-17} y={246} width={34} height={6} fill={gold} />
    </G>
  );
  return (
    <>
      {column(0)}
      {column(W)}
      {/* The crown in its wreath. */}
      {([1, -1] as const).flatMap((side) => wreathSide(cx, 96, 44, side).map((tr, i) => <Path key={`${side}${i}`} d={LEAF} transform={tr} fill={gold} />))}
      <Path d="M100 142 C94 146 88 146 84 143 M100 142 C106 146 112 146 116 143" fill="none" stroke={gold} strokeWidth={1.8} />
      <Path d="M80 108 L84 80 L93 94 L100 72 L107 94 L116 80 L120 108 Z" fill={gold} />
      <Rect x={79} y={111} width={42} height={6} rx={1.5} fill={gold} />
      {[84, 100, 116].map((x, i) => (
        <Circle key={x} cx={x} cy={i === 1 ? 68 : 77} r={3} fill={gold} />
      ))}
      {/* Acanthus scrolls and the fleur between them. */}
      <Path d={scroll} fill="none" stroke={gold} strokeWidth={2.2} strokeLinecap="round" />
      <Path d={scroll} transform={`translate(${W} 0) scale(-1 1)`} fill="none" stroke={gold} strokeWidth={2.2} strokeLinecap="round" />
      <Path d="M100 150 C93 166 93 182 100 200 C107 182 107 166 100 150 Z" fill={gold} />
      <Path d={scroll2} fill="none" stroke={gold} strokeWidth={1.8} strokeLinecap="round" />
      <Path d={scroll2} transform={`translate(${W} 0) scale(-1 1)`} fill="none" stroke={gold} strokeWidth={1.8} strokeLinecap="round" />
      <Circle cx={100} cy={214} r={3.5} fill={gold} />
      {/* A small fleur on the half drop, so the paper has no empty bands between the motifs. */}
      {[0, W].map((x) => (
        <G key={x} transform={`translate(${x} ${H})`}>
          <Path d="M0 -10 C-4 -2 -4 4 0 10 C4 4 4 -2 0 -10 Z" fill={gold} />
        </G>
      ))}
    </>
  );
}

/** The kit's wallpaper over its flood, full strength from the top to `hold` (0–1 of its height), gone by `gone`. */
export function KitWall({ kit, opacity = 0.24, hold = 0.45, gone = 0.8, color }: { kit: Kit; opacity?: number; hold?: number; gone?: number; color?: string }) {
  const ink = color ?? kit.gold;
  const id = `k${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const tiles = kit.wall === 'tiles';
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={`${id}p`} patternUnits="userSpaceOnUse" x={tiles ? -24 : -40} y={tiles ? -30 : -20} width={tiles ? 192 : 200} height={tiles ? 192 : 260}>
            {tiles ? <Tiles gold={ink} /> : <Damask gold={ink} />}
          </Pattern>
          <LinearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset={hold} stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset={gone} stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
          <Mask id={`${id}m`}>
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}g)`} />
          </Mask>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}p)`} mask={`url(#${id}m)`} />
      </Svg>
    </View>
  );
}
