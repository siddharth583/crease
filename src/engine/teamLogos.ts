// The club's two sides each wear a sports mark: one bold idea, a dark keyline round it so it reads on light and dark,
// and down to a tab-bar size. No lettering: the app names the side beside its badge. The sources and concept sheets
// are in design/logos.
// - Strikers, "Split ball": a lightning bolt strikes straight through the ball and out either side. Lightning blue,
//   the bolt ice white.
// - Royals, "Crown mane": a lion face on, its mane rising into a three-point crown with a gold jewel on each point.
//   Royal purple, the face in gold.
// The two differ in every way that shows at a glance: round against angular, bright blue against deep purple.
// Any other side gets the initials badge from its name instead.

const NAVY = '#061A33';
const PLUM = '#1E0B33';

const BALL = 'M128 30a98 98 0 1 1 0 196a98 98 0 1 1 0-196Z';
/** The ball's two seams. */
const SEAMS = 'M60 72 C84 100 86 156 60 184 L72 194 C102 160 100 98 72 62 Z M196 72 C172 100 170 156 196 184 L184 194 C154 160 156 98 184 62 Z';
const BOLT = 'M150 0 L82 142 H140 L100 256 L190 110 H134 L194 0 Z';

/** The lion's head: the mane rising into a crown. */
const MANE = 'M16 122 L34 32 L84 82 L128 12 L172 82 L222 32 L240 122 L214 198 L128 250 L42 198 Z';
/** An inner mane, a shade deeper, for depth. */
const MANE_IN = 'M40 128 L52 72 L84 104 L128 44 L172 104 L204 72 L216 128 L196 188 L128 230 L60 188 Z';
const FACE = 'M128 94 L194 112 L190 174 L128 224 L66 174 L62 112 Z';
const EYES = 'M80 130 L114 138 L110 152 L84 146 Z M176 130 L142 138 L146 152 L172 146 Z';
const NOSE = 'M104 166 H152 L128 192 Z';

/** A side's own logo as an SVG, or null when it has none. `id` keeps gradients apart when several share a page. */
export function teamLogoSvg(name: string, size: number, id = 'tl'): string | null {
  const key = name.trim().toLowerCase();
  const open = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-8 -8 272 272">`;
  if (key === 'copan strikers')
    return `${open}<defs><linearGradient id="${id}b" x1="0.15" y1="0.05" x2="0.85" y2="0.95"><stop offset="0" stop-color="#5BC0FF"/><stop offset="0.55" stop-color="#1E8FF0"/><stop offset="1" stop-color="#0B5CC4"/></linearGradient></defs>
<path d="${BALL} ${BOLT}" fill="${NAVY}" stroke="${NAVY}" stroke-width="14" stroke-linejoin="round"/>
<path d="${BALL} ${SEAMS}" fill="url(#${id}b)" fill-rule="evenodd"/>
<path d="M62 70 A82 82 0 0 1 128 42" fill="none" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="9" stroke-linecap="round"/>
<path d="${BOLT}" fill="#EAF6FF" stroke="${NAVY}" stroke-width="7" stroke-linejoin="round"/>
<path d="M162 14 L104 132" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/></svg>`;
  if (key === 'copan royals')
    return `${open}<defs><linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8A4FC4"/><stop offset="1" stop-color="#3F1A63"/></linearGradient><linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE08A"/><stop offset="1" stop-color="#E3A72F"/></linearGradient></defs>
<path d="${MANE}" fill="${PLUM}" stroke="${PLUM}" stroke-width="14" stroke-linejoin="round"/>
<path d="${MANE}" fill="url(#${id}m)"/>
<path d="${MANE_IN}" fill="#3F1A63" opacity="0.55"/>
<path d="${FACE}" fill="url(#${id}f)" stroke="${PLUM}" stroke-width="6" stroke-linejoin="round"/>
<path d="${EYES} ${NOSE}" fill="${PLUM}"/>
<path d="M128 192 V204 M128 204 L114 212 M128 204 L142 212" fill="none" stroke="${PLUM}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M34 32 h0.01 M222 32 h0.01" stroke="${PLUM}" stroke-width="32" stroke-linecap="round"/><path d="M34 32 h0.01 M222 32 h0.01" stroke="#F7C548" stroke-width="22" stroke-linecap="round"/>
<circle cx="128" cy="12" r="13" fill="#F7C548" stroke="${PLUM}" stroke-width="5"/></svg>`;
  return null;
}
