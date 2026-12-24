# Document chain templates

Each delivery moves through six documents (names in `../GLOSSARY.md`, paths in `../FSD-DIRECTORY-STRUCTURE.md`):
Craving → Flavor → Rise → Prep → donut → Taste.

**Link rule:** every document except Craving has a required `Source: <path>#<anchor> — <what it says>` pointing to an exact heading of the one before it. A generic "see SPEC" is not allowed. Donut links to a Prep delivery item, Taste to a Flavor acceptance item.

| Stage | Limit (lines) | Template | Example |
|---|---|---|---|
| Craving | 40 | `craving.md` | `examples/craving.md` |
| Flavor | 120 | `flavor.md` | `examples/flavor.md` |
| Rise | 60 | `rise.md` | `examples/rise.md` |
| Prep | 60 | `prep.md` | `examples/prep.md` |
| Donut | 30 | `fry.md` | `examples/fry.md` |
| Taste | 50 | `taste.md` | `examples/taste.md` |

- `craving.md`: problem, who, evidence, expected result, success, out of scope, and the user's verdict.
- `flavor.md`: behavior, inputs, exact messages, must never, external behavior, assumptions, answers, EARS acceptance items.
- `rise.md`: feasibility, risks, the mechanism of each must never, the one-way doors (landing), discarded alternatives, the cold read, open questions.
- `prep.md`: delivery order (each item closes Flavor items), proofs with the build, files touched, out of scope.
- `fry.md`: the `description` of a `fry/<NN>-<slug>.yaml` task.
- `taste.md`: result and one row per Flavor acceptance item.
