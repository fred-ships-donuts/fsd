# Document chain templates

Each delivery moves through six documents (names in `../GLOSSARY.md`, paths in `../FSD-DIRECTORY-STRUCTURE.md`):
Craving → Flavor → Rise → Prep → donut → Taste.

**Link rule:** every document except Craving has a required `Source: <path>#<anchor> — <what it says>` pointing to an exact heading of the one before it. A generic "see SPEC" is not allowed. Donut links to a Prep delivery item, Taste to a Flavor acceptance item.

| Stage | Template | Example |
|---|---|---|
| Craving | `craving.md` | `examples/craving.md` |
| Flavor | `flavor.md` | `examples/flavor.md` |
| Rise | `rise.md` | `examples/rise.md` |
| Prep | `prep.md` | `examples/prep.md` |
| Donut | `fry.md` | `examples/fry.md` |
| Taste | `taste.md` | `examples/taste.md` |

- `craving.md`: problem, who, evidence, expected result, success, out of scope, and the user's verdict.
- `flavor.md`: behavior, inputs, exact messages, must never, external behavior, assumptions, answers, EARS acceptance items.
- `rise.md`: feasibility, risks, the mechanism of each must never, the one-way doors (landing), discarded alternatives, the cold read, open questions.
- `prep.md`: delivery order (each item closes Flavor items), proofs with the build, files touched, out of scope.
- `fry.md`: the `description` of a `fry/<NN>-<slug>.yaml` task.
- `taste.md`: result and one row per Flavor acceptance item.
