# Wizard screen: interface libraries

- Stage: Rise
- Owner: Architect
- Size limit: 60 lines (body, without this header block)
- Source: docs/spec/wizard-screen/flavor.md#acceptance — the layout the library must meet

## Feasible

None

## Risks

None

## Discarded alternatives

The wizard needs a header and a footer present on every screen, a progress bar, a menu, multiple selection with "all", going back with `←`, and themes with their own colors. Data checked in the npm registry on 2026-10-31.

| Option | Version | Node | Model | Meets the layout | Points of attention |
|---|---|---|---|---|---|
| **Ink** (chosen) | 8.0.0 | >= 22 | Full screen with React components and flexbox layout | Fixed header, body and footer are natural; `useInput` covers the arrows; themes and symbols become React context | Requires `react >= 19.3` as a peer; 23 dependencies; Node >= 22 |
| @opentui/core | 0.8.0 | >= 26.4 (or Bun >= 1.3.14) | Rendering core in Zig | Meets it, with good performance | Pre-1.0 with frequent releases; restricts who can run the CLI |
| @clack/core | 1.5.1 | >= 20.12 | Low-level prompts with a customizable `render` | Header, footer and theme drawn in each `render`; `esc` and going back by hand | No fixed screen or layout |
| @inquirer/core | 12.0.6 | >= 20.17 | Custom prompts with hooks and theme | Header and footer via extra prompt content; going back is manual | No fixed screen; its own theme, not free colors |
| terminal-kit | 3.1.4 | >= 16.13 | Imperative terminal API | Meets it with a lot of manual layout code | Old style, poorly typed for TypeScript |
| blessed / neo-blessed | 0.1.81 / 0.2.0 | — | Full-screen widgets | Would meet it | Unmaintained; discarded |
| enquirer | 2.4.1 | — | Simple prompts | Does not meet it | Unmaintained since 2023; discarded |
| No library (`node:readline` + ANSI) | — | any | Own rendering | Meets it, with full control | All the keyboard, redraw and character-width code is on us |

Ink covers the layout out of the box (full screen, components, fixed header and footer). Claude Code is also built on it. The cost is Node >= 22 and React.

Sources: npm registry (`npm view`) for versions and `engines`; Ink x OpenTUI comparison at <https://blog.openreplay.com/opentui-alternative-ink/> and <https://betterstack.com/community/guides/scaling-nodejs/opentui-react/>.

## Open questions

None
