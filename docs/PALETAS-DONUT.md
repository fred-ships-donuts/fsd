# Donut palettes

Reference for the palettes tested for the CLI. The values are the fields of `Palette` in `src/cli/ui/theme.ts`.

## 1. Donut (current version)

The exact colors of the hand-made donut (`DONUT_MAP_22X9` in `src/cli/ui/art/donut.ts`), applied to the whole visual identity: the CLI, the words and the donut itself use the same shades.

| Field | Hex | Source color |
|---|---|---|
| `header` | `#f5b03e` | dough |
| `title` | `#fcb702` | yellow sprinkle |
| `focus` | `#f57ba8` | pink sprinkle |
| `checked` | `#fca8a6` | light pink sprinkle |
| `hint` | `#b79279` | light streak |
| `barFull` | `#de8013` | hole edge |
| `barEmpty` | `#875b4f` | chocolate glaze |
| `success` | `#fcb702` | yellow sprinkle |
| `warning` | `#de8013` | hole edge |
| `error` | `#fc5e5b` | red sprinkle |

Words `FRED` / `SHIPS` / `DONUTS` (`src/cli/ui/art/words.ts`): body in the dough `#f5b03e`, shadow in the glaze `#875b4f`.

The previous palette (colors close to the emoji, with the blue `#90c0e0` in the header, letters in beige `#f5e6c8` and shadow `#4a4538`) was replaced.

## 2. Alternative A: Strawberry

Dominant pink glaze, with honey in the title. Lighter than the current one, to gain contrast in the text.

| Field | Hex |
|---|---|
| `header` | `#ff8fb8` |
| `title` | `#ffd27a` |
| `focus` | `#ff6fa3` |
| `checked` | `#ffb3cc` |
| `hint` | `#9c7a6e` |
| `barFull` | `#ff6fa3` |
| `barEmpty` | `#4a3530` |
| `success` | `#90c0e0` |
| `warning` | `#ffb020` |
| `error` | `#ff5b5b` |

## 3. Alternative B: Milk chocolate

Light brown icing and cream, with the sprinkle blue only for success. Softer shades, meant for a dark terminal without fatigue.

| Field | Hex |
|---|---|
| `header` | `#e8c39e` |
| `title` | `#d9a25f` |
| `focus` | `#f2b680` |
| `checked` | `#f5d9b5` |
| `hint` | `#8c6a52` |
| `barFull` | `#c8843a` |
| `barEmpty` | `#5a3e2e` |
| `success` | `#9ed9e8` |
| `warning` | `#f0c040` |
| `error` | `#e8604c` |

## 4. Alternative C: Sprinkles

The most colorful version: each element uses a different sprinkle color. Blue, pink, yellow and red come from the emoji. Green and orange do not appear in the emoji and were added on purpose, to gain more color.

| Field | Hex | Source |
|---|---|---|
| `header` | `#90c0e0` | blue sprinkle |
| `title` | `#f070a0` | pink sprinkle |
| `focus` | `#f0b030` | yellow sprinkle |
| `checked` | `#ff6464` | red sprinkle |
| `hint` | `#a8a0b8` | faded lilac (added) |
| `barFull` | `#f070a0` | pink sprinkle |
| `barEmpty` | `#3c2a22` | dark glaze |
| `success` | `#7ed8a0` | green (added) |
| `warning` | `#ff9a4c` | orange (added) |
| `error` | `#ff4f4f` | red |

## Status

- Palette 1 is kept here. In `src/cli/ui/theme.ts` it is the `donut` theme, the default.
- Alternatives A, B and C are in `theme.ts` as `morango`, `chocolate` and `granulado`, for comparison.
- The **Theme** step of the wizard (6 of 7 in the Install flow) chooses between the four. It can also be changed directly in the `theme` field of `~/.fsd/config.json`.
