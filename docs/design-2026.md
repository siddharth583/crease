# Crease 2026 — design direction

Sources: @uidesignmahsa's 17 redesign reels; iOS 27 Liquid Glass (WWDC 2026); Nixtio's sports shots on Dribbble; the
F1 app redesign by Digiruu; the card-wallet stack (unipay); 2026 trend write-ups (bento grids, exaggerated minimalism
with big type, thumb-zone actions, calm dark-first UI, functional motion).

## The idea in one line

**The match is the screen.** Each page leads with its subject flooded in its team's colours, with one giant number,
glass controls on top and one white action under the thumb. Underneath sit calm grouped cards and bento tiles,
in Apple's system font and colours, in light or dark.

## Rules

1. **Flood, not box.** A page about a match, team, player or series opens on a full-bleed gradient in that side's
   colours (`Flood` in `src/components/Glass.tsx`). It runs under the status bar and fades into the page. Everything on
   it is white: the title, the pills, the crests in glass discs. The first hero sits straight on the flood (no card).
   The colour comes from `ownTeamTheme(name)?.accent`, and a match's two sides make a two-stop gradient (see `pairTint`
   in `src/app/(tabs)/index.tsx`). Without a team colour, use the pitch green `['#2E9E4F', '#0B5A2A']`.
2. **One giant number.** Each page has one hero figure in `font.heavy`, at 52–112 pt, with tight negative letter-spacing
   (about −4% of the size) and tabular numbers: the live score, a player's runs, a team's strength. Secondary figures
   sit in a `StatRow` or bento tiles.
3. **Two-tone titles.** `BigTitle` (38 pt heavy) says what the page is in the label colour, and how things stand in grey
   on the next line. Section headings: `SectionLabel` with `sub` ("Season **at a glance**").
4. **Liquid Glass (iOS 27).** Use `Glass` for anything floating: the tab bar, round buttons on a flood (`tone="onColor"`),
   the stat panel on a hero and the scroll-edge bar. iOS 27 glass has a *defined edge* (hairline plus a highlight along
   the top) rather than a drop shadow, and in dark mode it is a light grey, not black. Use glass only on floating
   layers, never on body cards.
5. **Hard scroll edge.** On long pages, the `ScrollEdgeBar` (glass, with a hairline under it and the page name small in
   the middle) fades in once the big title scrolls away. Use `Animated.ScrollView` with `onScroll` →
   `Animated.event(... { useNativeDriver: Platform.OS !== 'web' })`.
6. **Bento.** Show figures as a grid of tiles in different sizes. Give the most important one the tall tile, with a
   mini bar chart in it. Tiles: `colors.surface`, radius 24, padding 16, a small grey label on top, a big heavy number,
   and a grey foot line. Use a gold-tinted tile (`colors.goldDim`) for honours. See `Season` in Home.
7. **Meta as pills.** `MetaPill` holds the small facts (date, overs, series). Use `onTint` on a flood.
8. **One primary action, under the thumb.** On a flood, the primary action is a white pill (height 56, black 17 pt
   semibold label, soft shadow). Off a flood, use `Button` (accent pill). Secondary actions are round glass or inset icon
   buttons beside it.
9. **Group by time; show counts.** Lists get small grey headers ("Today", "Last week"), and filter chips carry counts.
10. **Drawn progress.** Show progress as a drawing: rings, bars, boxes to fill (`TrophyRace`), or a bar per match.
11. **Calm body.** Below the hero, use Apple's grouped style: a grey page, white (or #1C1C1E) cards with radius 20–24, no
    borders, hairline separators inset under the text, 17 pt semibold row titles, 13 pt grey subtitles, and chevrons.
    Don't use all-caps labels with letter-spacing (the old style). Use sentence case.
12. **Motion with a job.** Keep `Rise`/`FadeIn` for entrance and `PressableScale` for every tap, and `Ticker` for
    scores that change. Don't add decorative loops.
13. **Both appearances.** Every colour comes from `colors.*`, so light and dark both work. White-on-flood is the one
    fixed colour. Check both.
14. **Same features, easier to find.** Don't remove a feature or a route. Move it, group it, or make it bigger.

## Colour

Sources: Apple HIG › Color and › Dark Mode; the 60-30-10 rule; "tinted neutrals, one accent".

- **60-30-10 by weight.** About 60% is Apple's grouped neutrals (`bg`, `surface`; already cool-tinted, #F2F2F7 / #1C1C1E).
  About 30% is the label greys (text, separators, inactive). About 10% is colour. On a flood page, the flood *is* the 10%
  scaled up, so nothing else on it is coloured: white type, white or glass controls.
- **One tint, one job.** System Green means tap me or selected, and nothing else. Don't use it for data: charts and
  sparklines use the label colour, cyan or purple. This follows Apple: "don't use the same colour for interactive and
  non-interactive elements."
- **Meaning colours are fixed.** Yellow/gold is honours, red is wickets, live and deleting, team colours are identity.
  Never colour status alone; always pair it with a word or a glyph.
- **Floods are built, not picked** (`sideTint`, `pairTint` in `theme.ts`):
  - every flood colour is deepened until white type passes 3:1 (`forWhite`);
  - two sides share a gradient only when their hues are within about 100° (analogous). Complementary pairs turn muddy in
    the middle, so the leading side then wears its own colour into a 45%-deeper shade of the same hue.
- **Glass carries no colour of its own** (iOS 27): monochrome bars over colourful content. Tint only the one prominent
  action (the + button).
- **Dark mode is not an inversion.** Elevated layers are lighter (glass is light grey in dark), and text contrast stays
  4.5:1 or better. Small coloured text uses Apple's accessible variants (`accentInk`, `danger`, `gold`).

## Team identity

- **Colours:** Strikers are Lightning blue, Royals Royal purple with gold (`TEAM_THEMES` in `theme.ts`): one bright and
  one deep, so they part by lightness as well as hue; neither is the app's green (actions), red (wickets) or gold
  (honours). Small coloured text uses the side's `ink`, never its `accent`. A side whose accent is too light for white
  type can set a `flood` colour for its page tops.
- **Badges:** sports marks, symbol only, no lettering (`src/engine/teamLogos.ts`), each a different silhouette.
  Strikers, "Split ball": a lightning bolt strikes through the ball. Royals, "Crown mane": a lion whose mane rises into
  a jewelled crown. Concept sheets and source SVGs are in `design/logos/` (made with the logo-design skill; tested at
  16, 32 and 64 px on light and dark).

## Indian patterns

`Motif` in `src/components/Motif.tsx`. Each place has its own pattern, felt rather than seen:

| Place | Pattern |
| --- | --- |
| Home | jaali (Mughal lattice) |
| Stats: players, records, compare, rivalry | leheriya (Rajasthani waves) |
| Teams, awards, gold honour tiles | ajrakh (Kutch block-print star) |
| Player, Me | bandhani (tie-dye dots) |
| The match: toss, new, live, scorecard, error screens | kolam (threshold loops) |
| Series | buta (paisley) |

- `Flood` takes `motif`, at an opacity of about 6% (`WEIGHT` evens out filled patterns against line patterns).
- Patterns go only on floods, gold tiles, the share poster and error screens.
- Never put a pattern behind body cards or text-heavy areas.
- Light floods fade into the page through a pastel of their own hue (`tintToward`), never straight into grey (that
  reads as mud).
