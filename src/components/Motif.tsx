import { useId, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Mask, Path, Pattern, Rect, Stop } from 'react-native-svg';

// Crease's texture: a printed wallpaper for each place, in the language of the sides' kit papers (Kit.tsx): fine line
// work laid as a repeat, keylines and lighter panels giving it structure, and a few cricket emblems turning in it so it
// reads as a paper made for that page. Each place has its own layout, so no two screens share a paper:
// - seam: an argyle lattice, the ball in every lit diamond, stumps where the diamonds meet. Home, the share poster.
// - wagon: wagon-wheel medallions on a half drop, scoring-zone fans and small stars between. Stats.
// - duel: chevron bands, crossed bats and interlocked rings trading places row by row. Compare, rivalry.
// - stumps: shields with the stumps in them on a half drop, pinstripes between. Teams.
// - rays: an ogee lattice, a starred medal in a laurel wreath in each cell, rosettes where they meet. Awards.
// - trophy: an arcade, the cup under one arch and a ribboned medal under the next, on a plinth. Series.
// - bat: diagonal bands, a bat lying in each, balls and stitch diamonds between. Player pages, Me.
// - field: grounds on a half drop: the rope, the ring, the pitch and the field set, compass stars between. Matches.
// It holds full strength at the top and gives way well before the foot, so nothing sits in a flood's wash.

export type MotifKind = 'seam' | 'wagon' | 'duel' | 'stumps' | 'rays' | 'trophy' | 'bat' | 'field' | 'scorebook' | 'players' | 'records';

const f = (n: number) => Math.round(n * 10) / 10;
const poly = (pts: [number, number][]) => `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L')}`;
const TAU = Math.PI * 2;
const LINE = 2.2; // the drawn line
const KEY = 1.1; // keylines and lattice
const HAIR = 0.8; // the finest rules
const PANEL = 0.16; // the lighter panels

/** A ball: its rim, the seam as two bowed lines, and the stitches either side. */
function Ball({ cx, cy, r, c }: { cx: number; cy: number; r: number; c: string }) {
  const k = r * 0.28;
  const stitches = Array.from({ length: 6 }, (_, i) => {
    const t = ((i + 0.5) / 6) * Math.PI;
    const y = cy - r * 0.78 * Math.cos(t);
    const dx = k * 0.6 + r * 0.22 * Math.sin(t);
    return `M${f(cx - dx - 3)} ${f(y)} l3 1.1 M${f(cx + dx + 3)} ${f(y)} l-3 1.1`;
  }).join(' ');
  return (
    <G>
      <Circle cx={cx} cy={cy} r={r} fill="none" stroke={c} strokeWidth={LINE} />
      <Path d={`M${f(cx - k * 0.5)} ${f(cy - r)} Q${f(cx - k * 1.6)} ${cy} ${f(cx - k * 0.5)} ${f(cy + r)} M${f(cx + k * 0.5)} ${f(cy - r)} Q${f(cx + k * 1.6)} ${cy} ${f(cx + k * 0.5)} ${f(cy + r)}`} fill="none" stroke={c} strokeWidth={1.6} />
      <Path d={stitches} stroke={c} strokeWidth={1.1} />
    </G>
  );
}

/** Three stumps and their bails, `h` tall, standing on (x, y) at their foot centre. */
function Stumps({ x, y, h, c }: { x: number; y: number; h: number; c: string }) {
  const w = Math.max(2.4, h * 0.13);
  const gap = h * 0.3;
  return (
    <G>
      {[-1, 0, 1].map((i) => (
        <Rect key={i} x={f(x + i * gap - w / 2)} y={f(y - h)} width={f(w)} height={f(h)} rx={w / 2} fill={c} />
      ))}
      <Path d={`M${f(x - gap - w / 2)} ${f(y - h - 3)} H${f(x - 1)} M${f(x + 1)} ${f(y - h - 3)} H${f(x + gap + w / 2)}`} stroke={c} strokeWidth={2} strokeLinecap="round" />
    </G>
  );
}

/** A star of n points round (cx, cy). */
const star = (cx: number, cy: number, R: number, r: number, n = 5, turn = -Math.PI / 2) =>
  `M${Array.from({ length: n * 2 }, (_, i) => {
    const a = turn + (i * Math.PI) / n;
    const d = i % 2 ? r : R;
    return `${f(cx + Math.cos(a) * d)} ${f(cy + Math.sin(a) * d)}`;
  }).join(' L')} Z`;

/** A bat lying along +x from (x, y): handle, then the blade with a rounded toe and a spine down it. */
function Bat({ x, y, L, c, rotate = 0, ox, oy }: { x: number; y: number; L: number; c: string; rotate?: number; ox?: number; oy?: number }) {
  const hl = L * 0.32;
  const bw = L * 0.13;
  return (
    <G transform={rotate ? `rotate(${rotate} ${ox ?? x + L / 2} ${oy ?? y})` : undefined}>
      <Path d={`M${f(x)} ${f(y - 1.6)} H${f(x + hl)} V${f(y + 1.6)} H${f(x)} Z`} fill={c} />
      <Path
        d={`M${f(x + hl)} ${f(y - bw / 2)} H${f(x + L - bw / 2)} Q${f(x + L)} ${f(y - bw / 2)} ${f(x + L)} ${f(y)} Q${f(x + L)} ${f(y + bw / 2)} ${f(x + L - bw / 2)} ${f(y + bw / 2)} H${f(x + hl)} Z`}
        fill="none"
        stroke={c}
        strokeWidth={LINE}
      />
      <Path d={`M${f(x + L * 0.45)} ${y} H${f(x + L * 0.88)}`} stroke={c} strokeWidth={HAIR} />
    </G>
  );
}

/** A laurel branch: almond leaves along an arc from a0 to a1 (radians) round (cx, cy). */
function Laurel({ cx, cy, R, a0, a1, n, c, leaf = 10 }: { cx: number; cy: number; R: number; a0: number; a1: number; n: number; c: string; leaf?: number }) {
  const dir = Math.sign(a1 - a0);
  return (
    <G>
      <Path d={`M${f(cx + Math.cos(a0) * R)} ${f(cy + Math.sin(a0) * R)} A${R} ${R} 0 0 ${dir > 0 ? 1 : 0} ${f(cx + Math.cos(a1) * R)} ${f(cy + Math.sin(a1) * R)}`} fill="none" stroke={c} strokeWidth={1.2} />
      {Array.from({ length: n }, (_, i) => {
        const a = a0 + ((a1 - a0) * (i + 0.5)) / n;
        const x = cx + Math.cos(a) * R;
        const y = cy + Math.sin(a) * R;
        const deg = (a * 180) / Math.PI + (dir > 0 ? 180 : 0) + (i % 2 ? 35 : -35);
        return <Path key={i} d={`M0 0 Q${f(leaf * 0.32)} ${f(-leaf * 0.5)} 0 ${-leaf} Q${f(-leaf * 0.32)} ${f(-leaf * 0.5)} 0 0 Z`} transform={`translate(${f(x)} ${f(y)}) rotate(${f(deg)})`} fill={c} />;
      })}
    </G>
  );
}

/** Draw `node` at every given offset, so an emblem on a tile's edge or corner is whole across the repeat. */
const at = (pts: [number, number][], node: (x: number, y: number) => ReactNode) => pts.map(([x, y]) => <G key={`${x},${y}`}>{node(x, y)}</G>);
const CORNERS = (w: number, h: number): [number, number][] => [
  [0, 0],
  [w, 0],
  [0, h],
  [w, h],
];

type Paper = { w: number; h: number; x?: number; y?: number; turn?: number; draw: (c: string) => ReactNode };

const PAPERS: Record<MotifKind, Paper> = {
  // Home: an argyle. Diamonds 128 wide; the centre one lit with the ball in it, stumps in the dark ones at the corners,
  // a dashed overcheck through them all.
  seam: {
    w: 128,
    h: 128,
    x: -30,
    y: -20,
    draw: (c) => (
      <>
        <Path d="M64 0 L128 64 L64 128 L0 64 Z" fill={c} opacity={PANEL} />
        <Path d="M64 0 L128 64 L64 128 L0 64 Z" fill="none" stroke={c} strokeWidth={KEY} />
        <Path d="M64 9 L119 64 L64 119 L9 64 Z" fill="none" stroke={c} strokeWidth={HAIR} />
        <Path d="M0 0 L128 128 M128 0 L0 128" stroke={c} strokeWidth={HAIR} strokeDasharray="3 5" />
        <Ball cx={64} cy={64} r={19} c={c} />
        {at(CORNERS(128, 128), (x, y) => (
          <Stumps x={x} y={y + 13} h={24} c={c} />
        ))}
      </>
    ),
  },
  // Stats: a scorer's chart paper. A graph grid (fine every 16, keyed every 64), and in its squares the charts the
  // page is made of: a manhattan of overs, a donut of a share, a wagon wheel's fan of shots off the pitch, a worm of
  // the runs climbing. Each square turns a quarter on the half drop, so no two rows read alike.
  wagon: {
    w: 128,
    h: 128,
    x: -14,
    y: -10,
    draw: (c) => {
      const fine = Array.from({ length: 8 }, (_, i) => i * 16);
      const fan = [-160, -138, -118, -96, -74, -52, -30];
      const reach = [30, 40, 24, 44, 34, 42, 28];
      const worm: [number, number][] = [
        [70, 122],
        [80, 116],
        [88, 112],
        [96, 100],
        [104, 96],
        [112, 82],
        [122, 72],
      ];
      return (
        <>
          <Path d={fine.map((v) => `M${v} 0 V128 M0 ${v} H128`).join(' ')} stroke={c} strokeWidth={HAIR * 0.7} opacity={0.6} />
          <Path d="M0 0.5 H128 M0 64.5 H128 M0.5 0 V128 M64.5 0 V128" stroke={c} strokeWidth={KEY} />
          {/* A manhattan. */}
          <Path d="M8 56 H58" stroke={c} strokeWidth={KEY} />
          {[18, 30, 12, 40, 26].map((h, i) => (
            <Rect key={i} x={11 + i * 9.5} y={56 - h} width={7} height={h} rx={1.5} fill={c} opacity={i === 3 ? 1 : 0.75} />
          ))}
          {/* A donut. */}
          <Circle cx={96} cy={32} r={18} fill="none" stroke={c} strokeWidth={HAIR} />
          <Path d={`M96 14 A18 18 0 1 1 ${f(96 - 18 * Math.sin(TAU * 0.3))} ${f(32 - 18 * Math.cos(TAU * 0.3))}`} fill="none" stroke={c} strokeWidth={5} strokeLinecap="round" />
          <Circle cx={96} cy={32} r={3} fill={c} />
          {/* A wagon wheel's fan. */}
          <Path d="M8 118 A40 40 0 0 1 56 118" fill="none" stroke={c} strokeWidth={HAIR} strokeDasharray="2 3" transform="translate(0 -6) scale(1 1)" />
          {fan.map((a, i) => {
            const t = (a * Math.PI) / 180;
            const x = 32 + Math.cos(t) * reach[i]!;
            const y = 118 + Math.sin(t) * reach[i]!;
            return (
              <G key={a}>
                <Path d={`M32 118 L${f(x)} ${f(y)}`} stroke={c} strokeWidth={1.4} strokeLinecap="round" />
                <Circle cx={f(x)} cy={f(y)} r={2} fill={c} />
              </G>
            );
          })}
          <Rect x={30} y={112} width={4} height={10} rx={1} fill={c} />
          {/* A worm. */}
          <Path d="M68 124 H124 M68 124 V68" stroke={c} strokeWidth={KEY} />
          <Path d={poly(worm)} fill="none" stroke={c} strokeWidth={LINE} strokeLinejoin="round" />
          {worm.map(([x, y], i) => (i % 2 === 0 ? <Circle key={i} cx={x} cy={y} r={2.4} fill={c} /> : null))}
        </>
      );
    },
  },
  // Head to head: chevron bands, and between them crossed bats and interlocked rings trading places each row.
  duel: {
    w: 120,
    h: 140,
    x: -10,
    y: -10,
    draw: (c) => {
      const zig = (y: number) => `M0 ${y} L30 ${y - 8} L60 ${y} L90 ${y - 8} L120 ${y}`;
      const bats = (cx: number, cy: number) => (
        <G>
          <Bat x={cx - 25} y={cy} L={50} c={c} rotate={-42} ox={cx} oy={cy} />
          <Bat x={cx - 25} y={cy} L={50} c={c} rotate={-138} ox={cx} oy={cy} />
          <Circle cx={cx} cy={cy + 20} r={4.5} fill={c} />
        </G>
      );
      const rings = (cx: number, cy: number) => (
        <G>
          <Circle cx={cx - 9} cy={cy} r={15} fill="none" stroke={c} strokeWidth={LINE} />
          <Circle cx={cx + 9} cy={cy} r={15} fill="none" stroke={c} strokeWidth={LINE} />
          <Path d={`M${cx} ${f(cy - 11.6)} A15 15 0 0 1 ${cx} ${f(cy + 11.6)} A15 15 0 0 1 ${cx} ${f(cy - 11.6)} Z`} fill={c} opacity={0.5} />
        </G>
      );
      return (
        <>
          {[4, 74, 144].map((y) => (
            <G key={y}>
              <Path d={zig(y)} fill="none" stroke={c} strokeWidth={KEY} />
              <Path d={zig(y + 5)} fill="none" stroke={c} strokeWidth={HAIR} />
            </G>
          ))}
          {bats(30, 40)}
          {rings(90, 40)}
          {rings(30, 110)}
          {bats(90, 110)}
        </>
      );
    },
  },
  // Teams: shields with the stumps in them on a half drop, a small ball shield between, and double pinstripes.
  stumps: {
    w: 110,
    h: 150,
    x: -10,
    y: -16,
    draw: (c) => {
      const outline = (cx: number, cy: number, s: number, k = 1) =>
        `M${cx} ${f(cy - 30 * s * k)} L${f(cx + 25 * s * k)} ${f(cy - 22 * s * k)} V${f(cy + 2 * s)} Q${f(cx + 25 * s * k)} ${f(cy + 24 * s * k)} ${cx} ${f(cy + 34 * s * k)} Q${f(cx - 25 * s * k)} ${f(cy + 24 * s * k)} ${f(cx - 25 * s * k)} ${f(cy + 2 * s)} V${f(cy - 22 * s * k)} Z`;
      const shield = (cx: number, cy: number, s: number, inner: ReactNode) => (
        <G>
          <Path d={outline(cx, cy, s)} fill="none" stroke={c} strokeWidth={LINE} />
          <Path d={outline(cx, cy, s, 0.8)} fill={c} opacity={PANEL} />
          {inner}
        </G>
      );
      return (
        <>
          {[25, 29, 81, 85].map((x) => (
            <Path key={x} d={`M${x} 0 V150`} stroke={c} strokeWidth={HAIR} />
          ))}
          {shield(55, 50, 1, <Stumps x={55} y={66} h={28} c={c} />)}
          {at(
            [
              [0, 125],
              [110, 125],
              [0, -25],
              [110, -25],
            ],
            (x, y) => shield(x, y, 0.62, <Ball cx={x} cy={y + 1} r={8.5} c={c} />),
          )}
        </>
      );
    },
  },
  // Awards: an ogee lattice; a starred medal in a laurel wreath in each cell, an eight-point rosette where cells meet.
  rays: {
    w: 160,
    h: 200,
    x: -40,
    y: -40,
    draw: (c) => {
      const medal = (cx: number, cy: number) => (
        <G>
          <Laurel cx={cx} cy={cy} R={27} a0={Math.PI * 0.62} a1={Math.PI * 1.38} n={6} c={c} leaf={11} />
          <Laurel cx={cx} cy={cy} R={27} a0={Math.PI * 0.38} a1={-Math.PI * 0.38} n={6} c={c} leaf={11} />
          <Circle cx={cx} cy={cy} r={16} fill="none" stroke={c} strokeWidth={LINE} />
          <Circle cx={cx} cy={cy} r={12} fill={c} opacity={PANEL * 1.4} />
          <Path d={star(cx, cy, 9, 3.8)} fill={c} />
          <Path
            d={`M${cx - 6} ${cy + 30} L${cx - 11} ${cy + 44} L${cx - 5} ${cy + 41} L${cx - 2} ${cy + 46} L${cx} ${cy + 32} M${cx + 6} ${cy + 30} L${cx + 11} ${cy + 44} L${cx + 5} ${cy + 41} L${cx + 2} ${cy + 46} L${cx} ${cy + 32}`}
            fill="none"
            stroke={c}
            strokeWidth={1.4}
            strokeLinejoin="round"
          />
        </G>
      );
      const rosette = (cx: number, cy: number) => (
        <G>
          <Path d={star(cx, cy, 13, 5, 8, 0)} fill="none" stroke={c} strokeWidth={1.4} />
          <Circle cx={cx} cy={cy} r={3.5} fill={c} />
        </G>
      );
      const lattice = 'M0 0 C50 20 30 80 80 100 C130 120 110 180 160 200 M160 0 C110 20 130 80 80 100 C30 120 50 180 0 200';
      return (
        <>
          <Path d={lattice} fill="none" stroke={c} strokeWidth={KEY} />
          <Path d={lattice} fill="none" stroke={c} strokeWidth={HAIR} transform="translate(0 7)" opacity={0.7} />
          {at(
            [
              [0, 100],
              [160, 100],
              [80, 0],
              [80, 200],
            ],
            (x, y) => medal(x, y - 6),
          )}
          {at([[80, 100], ...CORNERS(160, 200)], (x, y) => rosette(x, y))}
        </>
      );
    },
  },
  // Series: an arcade on a plinth; the cup under one arch, a ribboned medal under the next, stars in the spandrels.
  trophy: {
    w: 220,
    h: 170,
    x: -40,
    y: -30,
    draw: (c) => {
      const arch = (x: number, inner: ReactNode) => (
        <G>
          <Path d={`M${x + 12} 150 V70 A43 43 0 0 1 ${x + 98} 70 V150`} fill="none" stroke={c} strokeWidth={LINE} />
          <Path d={`M${x + 19} 150 V71 A36 36 0 0 1 ${x + 91} 71 V150 Z`} fill={c} opacity={PANEL} />
          <Path d={`M${x + 19} 150 V71 A36 36 0 0 1 ${x + 91} 71 V150`} fill="none" stroke={c} strokeWidth={HAIR} />
          {inner}
        </G>
      );
      const cup = (cx: number, cy: number) => (
        <G>
          <Path d={`M${cx - 15} ${cy - 22} H${cx + 15} V${cy - 12} Q${cx + 15} ${cy + 6} ${cx} ${cy + 8} Q${cx - 15} ${cy + 6} ${cx - 15} ${cy - 12} Z`} fill={c} />
          <Path
            d={`M${cx - 15} ${cy - 17} Q${cx - 26} ${cy - 17} ${cx - 24} ${cy - 7} Q${cx - 22} ${cy} ${cx - 12} ${cy + 1} M${cx + 15} ${cy - 17} Q${cx + 26} ${cy - 17} ${cx + 24} ${cy - 7} Q${cx + 22} ${cy} ${cx + 12} ${cy + 1}`}
            fill="none"
            stroke={c}
            strokeWidth={LINE}
          />
          <Rect x={cx - 2.5} y={cy + 8} width={5} height={10} fill={c} />
          <Rect x={cx - 12} y={cy + 18} width={24} height={6} rx={1.5} fill={c} />
          <Rect x={cx - 15} y={cy + 25} width={30} height={4} rx={1} fill={c} />
        </G>
      );
      const medal = (cx: number, cy: number) => (
        <G>
          <Path d={`M${cx - 10} ${cy - 30} L${cx - 3} ${cy - 10} M${cx + 10} ${cy - 30} L${cx + 3} ${cy - 10}`} stroke={c} strokeWidth={4} />
          <Circle cx={cx} cy={cy + 4} r={15} fill="none" stroke={c} strokeWidth={LINE} />
          <Path d={star(cx, cy + 4, 9, 3.8)} fill={c} />
          <Ball cx={cx} cy={cy + 36} r={7} c={c} />
        </G>
      );
      return (
        <>
          {arch(0, cup(55, 102))}
          {arch(110, medal(165, 92))}
          {[0, 110, 220].map((x) => (
            <Path key={x} d={star(x, 30, 7, 2.6, 4)} fill={c} />
          ))}
          <Path d="M0 152 H220 M0 158 H220" stroke={c} strokeWidth={KEY} />
          <Path d="M0 164 H220" stroke={c} strokeWidth={HAIR} strokeDasharray="2 4" />
        </>
      );
    },
  },
  // Player, Me: diagonal bands at the angle of a drive, a bat lying in each, balls and stitch diamonds between.
  bat: {
    w: 130,
    h: 110,
    turn: -32,
    draw: (c) => (
      <>
        <Rect x={0} y={14} width={130} height={36} fill={c} opacity={PANEL} />
        <Path d="M0 14 H130 M0 50 H130" stroke={c} strokeWidth={KEY} />
        <Path d="M0 9 H130 M0 55 H130" stroke={c} strokeWidth={HAIR} />
        <Bat x={14} y={32} L={102} c={c} />
        <Ball cx={34} cy={82} r={11} c={c} />
        <Path d="M97 70 L109 82 L97 94 L85 82 Z" fill="none" stroke={c} strokeWidth={1.4} />
        <Circle cx={97} cy={82} r={2.4} fill={c} />
      </>
    ),
  },
  // The match: grounds on a half drop: the rope, the inner ring, the pitch and the field set; compass stars between.
  field: {
    w: 140,
    h: 180,
    x: -20,
    y: -30,
    draw: (c) => {
      const set = [0.3, 1.0, 1.7, 2.3, 2.9, 3.6, 4.2, 4.9, 5.6];
      const oval = (rx: number, ry: number) => `M70 ${90 - ry} A${rx} ${ry} 0 1 1 69.9 ${90 - ry} Z`;
      return (
        <>
          <Path d={oval(40, 50)} fill="none" stroke={c} strokeWidth={LINE} />
          <Path d={oval(34, 44)} fill={c} opacity={PANEL * 0.5} />
          <Path d={oval(22, 28)} fill="none" stroke={c} strokeWidth={HAIR} strokeDasharray="3 3" />
          <Rect x={66.5} y={79} width={7} height={22} rx={1} fill={c} />
          {set.map((a, i) => {
            const r = i % 3 === 0 ? 0.62 : 0.86;
            return <Circle key={i} cx={f(70 + Math.cos(a) * 40 * r)} cy={f(90 + Math.sin(a) * 50 * r)} r={2.3} fill={c} />;
          })}
          {at(CORNERS(140, 180), (x, y) => (
            <G>
              <Path d={star(x, y, 13, 3, 4)} fill={c} />
              <Circle cx={x} cy={y} r={18} fill="none" stroke={c} strokeWidth={HAIR} />
            </G>
          ))}
          {at(
            [
              [0, 90],
              [140, 90],
            ],
            (x, y) => (
              <Ball cx={x} cy={y} r={9} c={c} />
            ),
          )}
        </>
      );
    },
  },
  // The scorecard: a page from the scorer's book. Ruled lines, a strip of ball boxes holding the scorer's own marks
  // (the dot, a four, a six, the wide's cross, the no ball's ring, the bye's triangle, W for a wicket), five-bar
  // tallies, a total ruled off twice, and the ball in the margin. Set on a half drop so no two rows match.
  scorebook: {
    w: 176,
    h: 128,
    x: -12,
    y: -6,
    draw: (c) => {
      const mark = (k: number, x: number, y: number) => {
        const t = `translate(${x} ${y})`;
        switch (k) {
          case 0:
            return <Circle cx={x} cy={y} r={2.3} fill={c} />;
          case 1: // a four
            return <Path transform={t} d="M2 5.5 V-5.5 L-4.5 2 H5" fill="none" stroke={c} strokeWidth={1.8} strokeLinejoin="round" />;
          case 2: // a six
            return <Path transform={t} d="M3.5 -5 Q-4 -4.5 -3.6 1.6 A3.6 3.6 0 1 0 3.4 1.2 A3.4 3.4 0 0 0 -3.4 1" fill="none" stroke={c} strokeWidth={1.8} strokeLinecap="round" />;
          case 3: // wide
            return <Path transform={t} d="M-5 0 H5 M0 -5 V5" stroke={c} strokeWidth={1.8} strokeLinecap="round" />;
          case 4: // no ball
            return <Circle cx={x} cy={y} r={4.6} fill="none" stroke={c} strokeWidth={1.6} />;
          case 5: // bye
            return <Path transform={t} d="M0 -5 L5 4 H-5 Z" fill="none" stroke={c} strokeWidth={1.6} strokeLinejoin="round" />;
          default: // wicket
            return <Path transform={t} d="M-6 -4.5 L-3 5 L0 -1.5 L3 5 L6 -4.5" fill="none" stroke={c} strokeWidth={1.9} strokeLinejoin="round" strokeLinecap="round" />;
        }
      };
      const strip = (x0: number, y: number, marks: number[]) => (
        <G>
          <Rect x={x0} y={y} width={marks.length * 20} height={20} fill={c} opacity={PANEL * 0.6} />
          <Rect x={x0} y={y} width={marks.length * 20} height={20} fill="none" stroke={c} strokeWidth={KEY} />
          <Path d={marks.slice(1).map((_, i) => `M${x0 + (i + 1) * 20} ${y} V${y + 20}`).join(' ')} stroke={c} strokeWidth={HAIR} />
          {marks.map((k, i) => (
            <G key={i}>{mark(k, x0 + i * 20 + 10, y + 10)}</G>
          ))}
        </G>
      );
      const gate = (x: number, y: number) => (
        <Path d={`M${x} ${y} v16 M${x + 5} ${y} v16 M${x + 10} ${y} v16 M${x + 15} ${y} v16 M${x - 3} ${y + 14} L${x + 18} ${y + 2}`} stroke={c} strokeWidth={1.6} strokeLinecap="round" />
      );
      return (
        <>
          {/* The book's ruling, and its margin. */}
          <Path d={[16, 48, 80, 112].map((y) => `M0 ${y} H176`).join(' ')} stroke={c} strokeWidth={HAIR} opacity={0.7} />
          <Path d="M0 0 V128 M4 0 V128" stroke={c} strokeWidth={HAIR} />
          {strip(18, 22, [0, 1, 0, 6, 3, 0])}
          {gate(18, 56)}
          {gate(46, 56)}
          <Path d="M76 64 H118 M76 70 H118 M76 74 H118" stroke={c} strokeWidth={HAIR} />
          <Path d="M76 70 H118" stroke={c} strokeWidth={KEY} />
          <Ball cx={150} cy={64} r={11} c={c} />
          {/* The half drop: the next over's boxes, shifted along. */}
          {at(
            [
              [-88, 0],
              [88, 0],
            ],
            (x) => strip(x + 18, 86, [4, 0, 2, 5, 0, 1]),
          )}
          {at(
            [
              [0, 0],
              [176, 0],
            ],
            (x) => (
              <G>{mark(6, x - 30 + 30, 118)}</G>
            ),
          )}
        </>
      );
    },
  },
  // Players: a harlequin of tall diamonds, double keyed, every other one lit; a batter's helmet in one, a shield with
  // the bat and ball in the next, small four-point stars where the diamonds meet. Big, like the kit papers.
  players: {
    w: 200,
    h: 280,
    x: -40,
    y: -60,
    draw: (c) => {
      const diamond = (cx: number, cy: number, lit: boolean) => {
        const d = `M${cx} ${cy - 140} L${cx + 100} ${cy} L${cx} ${cy + 140} L${cx - 100} ${cy} Z`;
        const inner = `M${cx} ${cy - 126} L${cx + 90} ${cy} L${cx} ${cy + 126} L${cx - 90} ${cy} Z`;
        return (
          <G>
            {lit && <Path d={d} fill={c} opacity={PANEL} />}
            <Path d={d} fill="none" stroke={c} strokeWidth={KEY} />
            <Path d={inner} fill="none" stroke={c} strokeWidth={HAIR} />
          </G>
        );
      };
      const helmet = (cx: number, cy: number) => (
        <G>
          <Path d={`M${cx - 34} ${cy + 12} C${cx - 36} ${cy - 30} ${cx + 28} ${cy - 38} ${cx + 36} ${cy + 2}`} fill="none" stroke={c} strokeWidth={LINE + 0.4} strokeLinecap="round" />
          <Path d={`M${cx + 36} ${cy + 2} L${cx + 54} ${cy + 7}`} stroke={c} strokeWidth={LINE + 0.4} strokeLinecap="round" />
          <Path d={`M${cx - 34} ${cy + 12} L${cx + 12} ${cy + 12}`} stroke={c} strokeWidth={LINE} strokeLinecap="round" />
          <Path d={`M${cx + 12} ${cy + 6} Q${cx + 26} ${cy + 44} ${cx + 52} ${cy + 10}`} fill="none" stroke={c} strokeWidth={LINE} />
          <Path d={`M${cx + 22} ${cy + 8} V${cy + 30} M${cx + 32} ${cy + 8} V${cy + 32} M${cx + 42} ${cy + 8} V${cy + 26} M${cx + 14} ${cy + 20} H${cx + 48}`} stroke={c} strokeWidth={1.4} />
          <Circle cx={cx - 8} cy={cy + 2} r={8} fill="none" stroke={c} strokeWidth={1.6} />
          <Path d={`M${cx - 22} ${cy - 18} C${cx - 6} ${cy - 28} ${cx + 14} ${cy - 26} ${cx + 26} ${cy - 14}`} fill="none" stroke={c} strokeWidth={HAIR} />
        </G>
      );
      const shield = (cx: number, cy: number) => (
        <G>
          <Path d={`M${cx - 30} ${cy - 34} H${cx + 30} V${cy + 2} C${cx + 30} ${cy + 24} ${cx + 12} ${cy + 34} ${cx} ${cy + 42} C${cx - 12} ${cy + 34} ${cx - 30} ${cy + 24} ${cx - 30} ${cy + 2} Z`} fill="none" stroke={c} strokeWidth={LINE} />
          <Path d={`M${cx - 24} ${cy - 28} H${cx + 24} V${cy + 2} C${cx + 24} ${cy + 20} ${cx + 10} ${cy + 28} ${cx} ${cy + 35} C${cx - 10} ${cy + 28} ${cx - 24} ${cy + 20} ${cx - 24} ${cy + 2} Z`} fill={c} opacity={PANEL} />
          <Bat x={cx - 28} y={cy - 4} L={56} c={c} rotate={-55} ox={cx} oy={cy - 4} />
          <Ball cx={cx + 12} cy={cy + 14} r={7} c={c} />
        </G>
      );
      return (
        <>
          {diamond(100, 140, true)}
          {at(CORNERS(200, 280), (x, y) => diamond(x, y, false))}
          {helmet(100, 140)}
          {at(CORNERS(200, 280), (x, y) => shield(x, y))}
          {at(
            [
              [0, 140],
              [200, 140],
              [100, 0],
              [100, 280],
            ],
            (x, y) => (
              <G>
                <Path d={star(x, y, 12, 3, 4)} fill={c} />
                <Circle cx={x} cy={y} r={20} fill="none" stroke={c} strokeWidth={HAIR} />
              </G>
            ),
          )}
        </>
      );
    },
  },
  // Records: an honours board. Tall arched panels, double keyed, each crowned with a star in a laurel, ruled for the
  // names under it, a ribbon across its foot; the second column dropped half a panel.
  records: {
    w: 320,
    h: 320,
    x: -60,
    y: -40,
    draw: (c) => {
      const panel = (cx: number, top: number) => {
        const w = 120;
        const h = 280;
        const arch = (inset: number) =>
          `M${cx - w / 2 + inset} ${top + h - inset} V${top + 60} A${w / 2 - inset} ${w / 2 - inset} 0 0 1 ${cx + w / 2 - inset} ${top + 60} V${top + h - inset} Z`;
        return (
          <G>
            <Path d={arch(0)} fill={c} opacity={PANEL * 0.8} />
            <Path d={arch(0)} fill="none" stroke={c} strokeWidth={LINE} />
            <Path d={arch(8)} fill="none" stroke={c} strokeWidth={HAIR} />
            <Laurel cx={cx} cy={top + 58} R={24} a0={Math.PI * 0.62} a1={Math.PI * 1.36} n={6} c={c} leaf={10} />
            <Laurel cx={cx} cy={top + 58} R={24} a0={Math.PI * 0.38} a1={-Math.PI * 0.36} n={6} c={c} leaf={10} />
            <Path d={star(cx, top + 58, 13, 5.5)} fill={c} />
            <Path d={[0, 1, 2, 3, 4, 5].map((i) => `M${cx - 38} ${top + 112 + i * 22} H${cx + 38}`).join(' ')} stroke={c} strokeWidth={HAIR} />
            <Path d={[0, 1, 2, 3, 4, 5].map((i) => `M${cx - 38} ${top + 112 + i * 22} h${18 + ((i * 37) % 40)}`).join(' ')} stroke={c} strokeWidth={2.4} strokeLinecap="round" opacity={0.85} />
            <Path d={`M${cx - 54} ${top + 246} H${cx + 54} L${cx + 46} ${top + 256} L${cx + 54} ${top + 266} H${cx - 54} L${cx - 46} ${top + 256} Z`} fill="none" stroke={c} strokeWidth={1.6} />
          </G>
        );
      };
      return (
        <>
          {panel(80, 20)}
          {at(
            [
              [240, -140],
              [240, 180],
            ],
            (x, y) => panel(x, y),
          )}
        </>
      );
    },
  },
};

/** The paper for a place, filling its parent, full at the top and given way by the foot (it takes no taps). */
/** `fade={false}` keeps it at one strength top to foot: the paper under a whole page. */
export function Motif({ kind = 'seam', color = '#FFFFFF', opacity = 0.08, style, fade = true }: { kind?: MotifKind; color?: string; opacity?: number; style?: StyleProp<ViewStyle>; fade?: boolean }) {
  const id = `m${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const p = PAPERS[kind];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: Math.min(1, opacity * 2.5) }, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={`${id}p`} patternUnits="userSpaceOnUse" x={p.x ?? 0} y={p.y ?? 0} width={p.w} height={p.h} patternTransform={p.turn ? `rotate(${p.turn})` : undefined}>
            {p.draw(color)}
          </Pattern>
          <LinearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset="0.4" stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset="0.8" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
          <Mask id={`${id}m`}>
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}g)`} />
          </Mask>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}p)`} mask={fade ? `url(#${id}m)` : undefined} />
      </Svg>
    </View>
  );
}
