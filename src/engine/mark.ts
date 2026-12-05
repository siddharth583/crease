// The Crease mark, in one place: the app icon, the logo in the app and the logo on reports are all drawn from it.
// A bold white C whose open mouth holds the ball, with the ball's stitching running round the C: the letter, the ball
// and the seam in one shape. Few parts and fat strokes, so it still reads at the size of a favicon.

export const MARK_INK = '#FFFFFF';
/** The icon's background, top to bottom: Apple's System Green, lit from the top left and deepening (iOS 27 glass). */
export const MARK_PITCH = ['#4ADE7B', '#16A34A', '#065F2C'] as const;

/**
 * The mark on a 100-unit square. `stitch` is the colour of the seam on the C (the pitch green, so it reads as cut
 * into the white); pass the ink colour itself for a one-colour mark.
 */
export function markSvg(ink = MARK_INK, stitch: string = MARK_PITCH[1]) {
  // The C: a ring of radius 27 round (47, 50), open 40° either side of the right-hand point.
  return `<path d="M67.7 32.6 A27 27 0 1 0 67.7 67.4" fill="none" stroke="${ink}" stroke-width="15" stroke-linecap="round"/>
<path d="M67.7 32.6 A27 27 0 1 0 67.7 67.4" fill="none" stroke="${stitch}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="0.1 5.6" stroke-dashoffset="-3"/>
<circle cx="74" cy="50" r="8" fill="${ink}"/>`;
}

/**
 * The whole icon as an SVG: the green glass square and the mark. `rounded` gives it the corners of an app icon on a
 * phone (for logos drawn in the app and on reports); the icon files themselves stay square.
 */
export function appIconSvg(size: number, { rounded = true, id = 'cm', mark = true } = {}) {
  const rx = rounded ? 23 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
<defs><linearGradient id="${id}p" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="${MARK_PITCH[0]}"/><stop offset="0.55" stop-color="${MARK_PITCH[1]}"/><stop offset="1" stop-color="${MARK_PITCH[2]}"/></linearGradient>
<radialGradient id="${id}g" cx="0.3" cy="0.05" r="0.8"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.38"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs>
<rect width="100" height="100" rx="${rx}" fill="url(#${id}p)"/><rect width="100" height="100" rx="${rx}" fill="url(#${id}g)"/>
${mark ? markSvg() : ''}</svg>`;
}

/**
 * The mark alone on a transparent square, filling `fill` of it: Android's foreground layer and the splash. With `flat`
 * the whole mark is one colour (the seam cut out), for Android's one-colour themed icon.
 */
export function markAloneSvg(size: number, fill: number, { flat = false } = {}) {
  const inset = (100 - fill * 100) / 2;
  const body = flat ? markSvg(MARK_INK, 'none') : markSvg();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><g transform="translate(${inset} ${inset}) scale(${fill})">${body}</g></svg>`;
}
