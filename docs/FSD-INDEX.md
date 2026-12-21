# 🍩 FSD Documentation Index

This is the entry point for the FSD documentation. It says what each document covers and in which order to read them.

## Reading order

| # | Document | Covers |
|---|---|---|
| 1 | `FSD-CONCEPT.md` | Vision, identity and the donut philosophy |
| 2 | `FSD-DOUGH.md` | Foundation principles that guide decisions |
| 3 | `FSD-IMPLEMENTATION-STRATEGY.md` | How FSD evolves: phases and compatibility rules |
| 4 | `FSD-ARCHITECTURE.md` | Conceptual model and layers (CLI, Kitchen, Bench, Oven (execution environment), Cookbook, Bakers, Skills, Donuts, Rack, Fridge) |
| 5 | `FSD-DIRECTORY-STRUCTURE.md` | Directories created in a project (`bakery/` and `.fsd/`) and the donut lifecycle |
| 6 | `GLOSSARY.md` | Definition of each term |
| 7 | `spec/MAP.md` | Behavior of the `fsd` CLI |
| 8 | GitHub issues and the Project board | Implementation donuts of the CLI |

## Sources of truth

- Philosophy: `FSD-CONCEPT.md` > `FSD-DOUGH.md` > `FSD-IMPLEMENTATION-STRATEGY.md`.
- Structure and layers: `FSD-ARCHITECTURE.md` and `FSD-DIRECTORY-STRUCTURE.md`. The glossary only indexes terms.
- CLI behavior: `docs/spec/MAP.md`.

## Naming rule

Documents use `-` in file names, never `_`.
