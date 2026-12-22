# Wizard header: donut and CLI name

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 6.10 The donut and the name in the header

> **History.** Superseded by 6.12 (`docs/spec/wizard-screen/flavor.md`). The files and tests cited in this section (`Chrome.tsx`, `donutArt.ts`, `emojiDonut.ts`, `wordArt.ts`, `shadowFont.ts`, `pixelFont.ts` and their tests) were removed in the 2026-11-07 reorganization; the current header is in `src/cli/ui/art/donut.ts` and `src/cli/ui/art/words.ts`.

The header of the start screen (6.1) is the 🍩 donut and the name `FRED` / `SHIPS` / `DONUTS`. This section is the reference for how it is made and what was decided; the version approved by the author is in the backup `~/Backups/fred-ships-donuts-responsive-FINAL-2026-11-02`.

**Author's rules**

- The content of the frame is left-aligned.
- The frame (the content plus the 2-line border) takes **at most 35% of the window height**.
- The three words, **stacked vertically**, are the minimum the header must show and must stay legible: when they conflict with the 35% cap, they win.
- The starting size is **80 × 24**.
- The adopted donut is the one from the `…-responsive-FINAL` backup (the author called it perfect); the limit at small sizes is what a block terminal can draw (below).

**The origin of the donut**

- `emojiDonut.ts` stores the 🍩 emoji from the Noto Color Emoji font as a grid of 192 × 96 sub-pixels, generated once; the CLI does not read the font at runtime.
- The author's terminal (gnome-terminal, VTE 0.76) does not advertise sixel (DA1 response `61;1;21;22`) and has no graphics protocol, so the donut is always **character blocks** with two colors per cell. The one-line emoji looks perfect because the terminal draws it with real pixels; the block donut cannot reach that.

**The algorithm** (`donutArt.ts`)

1. The emoji is cropped to the box of its opaque pixels (`BOX`) and fitted whole into the grid: nothing is cut off and no mask is imposed (the chocolate top, the golden side and the sprinkle on top stay as in the icon). Ellipse and superellipse masks were tested and discarded (the ellipse thins the ends, the superellipse looks square).
2. The columns follow the emoji's aspect ratio: `emojiCols(linhas)` = 12 (5 rows), 15 (6), 22 (9), 25 (10), 30 (12), 35 (14), 65 (26).
3. Each cell is a grid of 8 × 8 samples (`SUB`), each one the area average of the source; a sample with less than 70% opacity (`OPAQUE_SHARE`) is transparent. Lower thresholds create wisps at the edges.
4. `fit` chooses, per cell, the block and the two colors that best represent the samples. Candidates: the 15 quadrants, the lower eighths `▁▂▃▅▆▇`, the left eighths `▏▎▍▋▊▉` and `▔`. The cost is the spread of the colors around the mean, on each side, plus 15 000 per sample on the wrong side of transparency. The background is transparent only when half or more of the back samples are transparent; a single-color cell becomes `█`.
5. Loose vertical one-eighth slivers (`▏` `▕`), with nothing above or below, are erased.
6. A foreground block is never left without a color (the terminal would use the default color); only the background can be transparent.
7. The drawing is cached by size (64 entries), because dragging the window passes through one size at each step.

**Version in the code (not confirmed as the good one: the author rejected it at the end of the 2026-11-02 session, and the good version is yet to be identified).** It is the one from the `…-responsive-FINAL` backup, which he had called perfect: quadrants and eighths, nothing else, at all sizes (the sha256 fingerprint of the 35 × 14 is in the tests). Color error against the emoji (lower is better) and silhouette overlap, measured on this version:

| Rows | Error | Silhouette |
|---|---|---|
| 5 | 920 | 0,933 |
| 6 | 802 | 0,943 |
| 7 | 670 | 0,951 |
| 8 | 591 | 0,954 |
| 9 | 527 | 0,963 |
| 10 | 439 | 0,968 |

At 6 rows there are 15 × 6 cells, at most about 30 × 12 color pixels: the jaggedness comes from the medium (blocks), not from the algorithm. Only a real image or more rows would solve it; the second exceeds the 35% cap.

**Discarded attempt: sextants.** Up to 9 rows, the 60 sextants of 2 × 3 pixels (U+1FB00…) as candidates, plus a 3× penalty for losing color where the image has color (a dot of background in the middle of the chocolate), lowered the error (6 rows: 737; 8: 433; 9: 387) and made the hole and the sprinkles sharper, but the author went back to the backup version. The code and the test of that version are kept outside the project (`scratchpad/parked/donutArt.with-sextants.ts` and `donutQuality.with-sextants.test.ts`). Also tested and discarded: filling isolated transparent samples, and using the dominant color of the sample instead of the mean (the grayish-purple smudges, from a sprinkle mixed with the chocolate inside the same cell, remain: they come from the cell having only two colors).

**The name** (`wordArt.ts`, `shadowFont.ts`, `pixelFont.ts`)

The words are drawn only at sizes that have sharp letters; the `ANSI Shadow` font (the one in the GSD banner) is sharp only at its 6-row size and, squeezed into 3, 4 or 5, turns to mush (the leg of the `R` and the bar of the `E` merge, wisps remain under the letters). That is why there is one font for each size:

| Rows per word | Font | Cells per word (`FRED` / `SHIPS` / `DONUTS`) |
|---|---|---|
| 6 | `ANSI Shadow` at native size (`shadowFont.ts`, resampled by `wordArt.ts`); shadow of `╗ ║ ╝` as a solid band | 32 / 35 / 53 |
| 4 | quadrant pixel font: letters of 10 × 7 pixels, curves and diagonals, shadow of 2 pixels to the right and 1 below; the shadow is not drawn inside the letter's own hollow | 24 / 28 / 36 |
| 2 | sextant pixel font (2 × 3 per cell): letters of 8 × 5 pixels, 2-pixel stems, **no shadow** (it weighed as much as the letter and became a gray checkerboard) and one row of pixels of spacing between the words | 20 / 24 / 30 |

Colors: body `#f5e6c8` (light beige); shadow `#9c9076` at 6 rows and `#6a624e` at 4 (dark enough for the body to be what the eye reads); the frame uses the theme's header color.

**The layout** (`heroLayout` in `Chrome.tsx`)

- The frame takes the window width minus 2 (the root padding); `heroShareRows(linhas)` = `floor(linhas × 0,35) − 2` is the maximum number of content rows within the 35%, and `HERO_RESERVED_ROWS = 11` is what the menu takes below the frame content (border 2, margin 1, title 2, three options, footer 3).
- Order of choice: (1) the largest words (6, 4 or 2 rows) that fit within the 35%, with the largest donut beside them (up to 26 rows, at most the allowed height); (2) the same words alone, if the donut does not fit in the width; (3) exceeding the 35% only as much as needed, the 2-row words (6 content rows) with the donut no taller than them; (4) those words alone; (5) only the donut, the largest within the 35%; (6) the one-line header.
- With 6 to 11 content rows within the 35% the words have 2 rows, from 12 to 17 they have 4, and from 18 on they have 6; the cap rules, even with space left over in the window.
- Smallest windows: the (2-row) words fit from 17 rows and 36 columns (with the donut, from 51 columns); only the donut, from 20 rows and 18 columns; below that, the one-line header.

| Window | Words (rows) | Donut (rows × columns) | Frame |
|---|---|---|---|
| 80 × 24 | 2 | 6 × 15 | 8 rows (33%) |
| 100 × 28 | 2 | 7 × 17 | 9 (32%) |
| 120 × 30 | 2 | 8 × 20 | 10 (33%) |
| 120 × 35 | 2 | 10 × 25 | 12 (34%) |
| 120 × 40 | 4 | 12 × 30 | 14 (35%) |
| 150 × 60 | 6 | 19 × 47 | 21 (35%) |
| 80 × 20 | 2 | 6 × 15 | 8 (40%, exceeds the cap: the words win) |
| 80 × 17 | 2 | 6 × 15 | 8 (47%) |
| 80 × 16 | one line | — | — |
| 38 × 40 | 2 | — (no space) | 8 |
| 20 × 40 | — | 5 × 12 | 7 |

**Files** (history: removed in the 2026-11-07 reorganization, see 6.12 and 9): `Chrome.tsx` (layout and drawing), `donutArt.ts`, `emojiDonut.ts`, `wordArt.ts`, `shadowFont.ts`, `pixelFont.ts`, `sextant.ts` (only the 2-row letters use the sextants).

**Tests**

- `donutQuality.test.ts`: against the emoji itself, at all heights from 5 to 40 rows (error below the curve `7200 / linhas^1,15`, silhouette overlap above a floor, no drop of more than 10% when going up one row), specific limits at 8 sizes (maximum error 870, 640, 475, 375, 340, 255, 190 and 148 at 6, 8, 10, 12, 14, 18, 22 and 28 rows), widths from half to double the aspect ratio, aspect ratio, no cropping, hole in the middle, colors, no loose cells and the fingerprint of the 35 × 14.
- `heroLayout.test.ts`: in every window from 20 to 200 columns by 10 to 60 rows, nothing exceeds the window, the emoji's aspect ratio is kept, the frame takes at most 35% (the only exception is the 2-row words, and then the frame is only the words), the words appear where they fit and never shrink when the window grows (except when the donut comes in beside them); the 80 × 24 as an explicit case.
- `pixelFont.test.ts`: each letter of the name at the 2- and 4-row sizes, only quadrant blocks (4 rows) and sextant blocks (2 rows), sextant numbering as in Unicode, the hollow of an `O` without shadow, the empty spacing row and the shadow contrast.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | the header is built from this superseded section instead of 6.12 | A1 |

## External behavior

None - this section is history; the current header is in `docs/spec/wizard-screen/flavor.md`.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 The header follows 6.12

WHEN the start screen is drawn THEN the header SHALL follow 6.12 in `docs/spec/wizard-screen/flavor.md`; this section is history and holds no current requirement.
