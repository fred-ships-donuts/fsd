# Wizard screen: progress bar, themes and layout

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 6.4 Footer progress bar

- In the Install flow the bar represents steps 1 to 7 (the menu does not count); in the Uninstall flow (6.8), steps 1 to 3. Each completed step fills its fraction: `passos concluídos / total de passos`.
- The Conflicts step is conditional. When it does not apply, it takes 1 off the total (6 or 5) and the bar is recalculated. Changing the skill selection or the scope changes the total.
- The bar is **full when the last step is completed** (the summary). On a step still in progress it shows only the steps already completed.
- Going back with `←` shrinks the bar.
- With `NO_COLOR` or a terminal without color, the bar uses only the symbols, without color.

### 6.5 Themes

- A theme defines the interface colors: header, step title, focused item, checked item, key hint, progress bar (full and empty part), success, warning and error.
- Themes: **Donut** (default, colors of the 🍩 emoji in the Noto Color Emoji font: chocolate frosting, golden and orange dough, pink frosting, blue and red sprinkles), **Strawberry**, **Milk chocolate** and **Sprinkles**. The last three are alternatives to Donut for comparison; the values are in `docs/DONUT-PALETTES.md`.
- The **Theme** step of the Install flow (6) chooses the theme and shows the preview on the screen itself. The saved theme applies from the moment the CLI opens.
- The `theme` field of `config.json` (8.2) stores the theme name. An unknown value falls back to Donut.
- The symbols (selection marker, arrows, bar fill) are a single Unicode set; there is no choice of symbols nor an ASCII alternative in v1 (decided on 2026-11-09, #14).
- The four themes stay; there is no single final palette. In v1 the theme is appearance only, with no other use (decided on 2026-11-09, #15).

### 6.7 Open layout items

1. ~~**Logo and header items**~~: decided, and described in full in 6.10 (the donut, the name, the responsive layout and the tests). The 🍩 emoji is generated once from the Noto Color Emoji font and stored in `emojiDonut.ts`, removed on 2026-11-07: today the donut is the pixel map of 6.12. The destination (`~/.fsd/skills`) left the header.
3. ~~**Symbols**~~: decided (2026-11-09, #14): the single Unicode set is final; no ASCII alternative in v1.
4. ~~**Terminal width**~~: decided in 6.10 and 6.11: the header follows the window from 17 rows and 18 columns (the exact minimums are in 6.10; below them, the one-line header), and the body cuts off what does not fit instead of compressing.
5. ~~**Final palette**~~: decided (2026-11-09, #15): the four themes remain in the Theme step, with Donut as the default (6.5).

### 6.11 Redraw and small windows

- **Redraw** (`ui/terminal/frameWriter.ts`, installed by `ui/run.ts`): Ink erases the previous frame line by line and writes the new one in pieces, which after a resize shows a blank screen or a torn frame. The writer replaces this with a line diff against the previous frame, with the absolute position of each line, in **a single write** between BSU and ESU (DEC 2026) when the terminal is known to honor them (VTE 0.68 or newer, kitty, ghostty, iTerm2, WezTerm, alacritty…; never in tmux; `FSD_SYNC=1` or `0` forces it). On resize (or on the first frame) all lines are rewritten, each one erasing the rest of the line, and the end of the screen is erased; **the screen is never cleared before painting**, so a terminal that ignores BSU does not show a blank screen either. The cursor stays on the last line. The line erasing that Ink does on its own when the window narrows is discarded (it would erase what the diff thinks is on screen) and the next frame is written in full.
- **Resize** (`ui/run.ts`): the size enters the `App` as a prop and a `resize` listener registered before Ink calls `rerender` synchronously, ignoring same-size events; a single frame comes out, already at the new size.
- **Short and narrow windows**: header and footer do not shrink; the body cuts off what does not fit (`overflowY` hidden, with the inner content not shrinking) instead of compressing the lines on top of each other. Below 20 rows the step header becomes one line, below 12 the footer loses the progress bar, long text is cut with `…` and the lists scroll to keep the focused line visible (`listRows`).
- **Performance**: `NODE_ENV=production` via `env.ts` (React in development mode is much slower); the header has a single size (6.12), so the donut is drawn once and the figures are recomposed only when the window changes.
- **Verified** on the real gnome-terminal (VTE 0.76): 80 resize steps (974 × 682 → 1374 × 784 → 700 × 380 and back), with the window on the left and on the right of the monitor, with no blank sample. The drag was done with `wmctrl` (in steps); dragging with the mouse and other terminals were **not verified**, and the drag was not repeated after the layout changed to the 35% cap and the 2- and 4-row fonts.
- **Sextants**: they come from a fallback font (Noto Sans Symbols2) in gnome-terminal; in another font or terminal they may come out misaligned. Only the 2-row letters depend on them.
- **Tests** (removed on 2026-11-07, see 6.12): `frameWriter.test.ts` (diff, one write, BSU/ESU, pass-through of sequences that are not a frame, Ink's erasing), `App.test.tsx` ("wizard in small windows": from 100 × 30 to 24 × 5, plus list scrolling) and `resize.test.ts` (the real program in a tmux: no frame larger than the window, and what is left on screen after each resize).

### 6.12 The final header (2026-11-07)

Replaces what 6.10 and 6.11 say about sizes and frame; the rest of them is history.

- **A single size, the 80 × 24 one, in any window.** Nothing scales with the window: the donut is always the 22 × 9-cell one and the three words (`FRED`, `SHIPS`, `DONUTS`), stacked, are always the 3-row ones each (9 content rows). Window too narrow for both: only the words; not even them: only the donut; not even that (or fewer than 9 free rows above the menu): the one-line header.
- **No frame.** The menu header and the box of the step screens have no border (the blue `#90C0E0` one is gone); the title of those screens stays in the palette's blue. The menu header takes 9 rows, the step screens' header 2 to 3.
- **The donut is a hand-made pixel map** (`src/cli/ui/art/donut.ts`, `DONUT_MAP_22X9`: 44 × 27 pixels, 1 pixel = 1 sextant, fixed palette of 9 colors, black is the terminal background). Each group of 2 × 3 pixels uses at most 2 colors (cell limit). It changes only by explicit order of the author.
- **The words** are the 3-row pixel font in `src/cli/ui/art/words.ts`: letters 8 pixels tall (9 with the shadow), 3-pixel stems and 2-pixel bars, a 1-pixel shadow to the right and below in the frosting `#875B4F`; in a cell with body, shadow and empty space, the empty space takes the shadow color. Colors: body in the dough `#F5B03E`, shadow in the frosting `#875B4F` (the donut's palette, `docs/DONUT-PALETTES.md`). Across the whole header (from edge to edge, over the background, the letters and the donut) **sprinkles fall** (3-pixel rods, diagonal or lying flat, pink, blue, red, light pink and yellow, each with its own motion: speed, drift to one side, curved or zigzag sway and spin, `src/cli/ui/art/snow.ts`), like snow; over the letters and the donut they appear only where the cell allows (two colors at most), in the solid parts.
- **Versions: git only.** The physical versioning (SemVer folders, `save.sh`, `logos/`, `words/`, `header/`) and the lock on frozen sections (`check-frozen.mjs`) were abolished on 2026-11-07; only the file in use exists, and the history is git's.
- **Old header code** (the emoji resampling, `emojiDonut.ts`, and the 6-, 4- and 2-row fonts) was removed in the 2026-11-07 reorganization, as were the tests.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | the progress bar shows 100% before the summary is completed | A1 |

## External behavior

None - the screen is drawn by fsd in the terminal.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 12.13 The progress bar reaches 100% only when the summary is completed, and uses 5 steps in the Install flow when conflicts do not apply (6 when they do).

The progress bar SHALL reach 100% only when the summary is completed, and SHALL count 5 steps in the Install flow when there is no conflict (6 when there is).

### A2 12.14 The chosen theme and auto-update appear preselected and apply from the first screens on the next run.

WHEN the wizard opens again THEN it SHALL show the chosen theme and auto-update preselected and SHALL apply them from the first screens.

### A3 12.29 The Conflicts step appears only when there is a conflict, and the total number of steps follows the scope and skill choices (7, 6 or 5).

The wizard SHALL show the Conflicts step only when there is a conflict, and the total number of steps SHALL follow the scope and skill choices (7, 6 or 5).
