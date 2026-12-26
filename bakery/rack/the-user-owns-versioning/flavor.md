# Flavor (SPEC): the-user-owns-versioning

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: craving.md#expected-result — the product works as if git did not exist, and one rule says the agent does not version by its own will

**Approved**: 2026-12-26 - user: "aprovado os três, bake. pode seguir para o prep / faca os testes da skill daqui pra frente com opus 5.6" - sha: 773b413acb19

## Behavior

- **No git.** fsd keeps its own memory of a delivery and never runs, reads or looks for git.
- **The accepted state.** The first `fsd fry add` or `fsd fry start` of a donut records the code as it is. `fsd check fry` compares the code now with the last state it accepted, and refuses what it refuses today: a test deleted, skipped or isolated, a suppression with no reason, fewer assertions. When it passes, the code now becomes the accepted state. Nothing else replaces it. `fsd check takeout` makes the same comparison, so a test weakened after the last task does not leave.
- **The proofs.** `fsd check taste` runs the proofs and writes in `proofs.md` the code id: 12 hex characters of a hash of the project's code. `fsd check takeout` calculates it again and closes the delivery only when it is the same. When a file that already existed changes while the proofs run, the result is `fail`: no proof saw that code.
- **The code** is every file of the project, except the `bakery/` of the root; at any depth, the folders whose name starts with a dot, `node_modules`, `venv` and `__pycache__`; and `dist`, `build`, `out`, `target`, `coverage` and `vendor` at the root or beside a package manifest. A `src/build/` written by hand is code.
- **The rule** is a file, `rules/versioning.md` in the `.claude/` folder of the scope, which Claude Code loads at the start of every session. No skill repeats it. Its whole text is: `Never do versioning (git) on your own. The user decides.`
- **The installation** writes only in `.fsd/`, `bakery/`, `.claude/skills/` and `.claude/rules/versioning.md`. The rule comes with the skills: installing or updating them writes it, and uninstalling all of them deletes it, so nothing of fsd stays behind. A `versioning.md` that the user wrote or edited is never changed or deleted. Lines that an older version added to other files stay as they are.
- **The skills** tell nobody to commit, and a task ends when its check passes and it is `done`.

## Inputs

- `fsd check fry [donut]`: omitted, the only donut in progress. `--test-deleted "<path> - <why>"`, repeatable, justifies a test file that left with its requirement.
- `--staged`, `--message` and `--message-file` leave `fsd check fry`.
- In `taste.md`, `Closed` takes `fixed - <the test that proves it>`, the name of a test that starts with its item (`A2 …`) and is in a test file of the code, or `user: "<their words>"`.

## Outputs and messages

- `fsd check fry`: `fry check: ok`, exit 0; each refusal with the text of today, exit 1, and for a deleted test `<path>: test file deleted (run again with --test-deleted "<path> - <why>")`.
- The rule edited by the user: `rule kept: .claude/rules/versioning.md was changed`, with the exit code of the run.
- No accepted state: `no starting point for <donut> (run: fsd fry start <donut> <n>)`, exit 1.
- Accepted state deleted or changed by hand: `the starting point of <donut> is missing or was changed by hand (put accepted.json back)`, exit 1, in `fsd fry add`, `fsd fry start`, `fsd check fry` and `fsd check takeout`.
- `fsd check taste`: `Code: <id>` and `Result: <n> pass, <n> fail`, with no `HEAD` or `Tree` line; `code changed while the proofs ran: <up to 5 paths>`, exit 1.
- `fsd check takeout`: `proofs.md: the code changed after the proofs (run: fsd check taste <donut>)`, exit 1; the same message for a `proofs.md` with no code id.
- A finding closed another way: `taste.md:<line>: closed by neither a fix with its test nor the user's words`, exit 1.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | the product uses git, or needs it to work | A1 |
| N2 | a delivery stops because a commit is missing | A2 |
| N3 | a text of the product mentions git, a commit, versioning or anything alike, except the one rule | A3 |
| N4 | the agent commits by its own will | A4 |
| N5 | a delivery closes with proofs older than its code | A6 |
| N6 | a deleted, skipped or weakened test is accepted | A7 |
| N7 | a weakened test passes because the starting point was recorded again | A8 |

## External behavior

| Behavior relied on | Verified by | Evidence |
| --- | --- | --- |
| Claude Code loads the `.md` files of `.claude/rules/` with no `paths` at launch, in the project and in the user's folder | doc | https://code.claude.com/docs/en/memory |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Which files are the code | the list in `## Behavior`, fixed, with no setting | the project has nobody else to say what is generated; a setting can come later | y - Q6 delegated |
| The changelog, whose history mentions git | it leaves the published package and stays in this repository | the history is not rewritten, and the product does not deliver it | y - Q6 delegated |
| The options that leave `fsd check fry` | removed at once, `unknown option`, exit 1 | they exist only for commit hooks | y - Q6 delegated |
| The license, with the address of the author at github.com | stays | it is a legal text and a contact | y - Q6 delegated |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 how to guarantee it, by text and measure or by a lock: "ewcomendado" - by text and measure, A4
- Q2 only `git commit` or every operation, Q3 where the delivery stops for the commit: "recomendado", "recomendado" - N4, N2, as Q4 changed them
- Q4 what must never happen: "usar qualquer operacao git. entrega parar por agente dizer que falta commit. deve ser: entrega é independente de git. o produto é indpendente de git. o produto agnostico a git. ignorar existencia de git." - N1, N2
- Q5 how far it goes: "essa questao do git serve para o projeto inteiro, o produto nao deve sugerir git, quem manda é o usuario. o agente ate pode falar por ser um modelo sugestivo, MAS O PRODUTO NAO PODE INSTIGAR DE MANEIRA NENUHMA. se bobear nao devemos nem CITAR O GIT nos textos do produto inteiro pra nao dar chance pro azar" - N3
- Q6 the four defaults: "o que é decisao minha tu pergunta, mas apenas decisoes que nao permitem seguir adiante" - Assumptions
- Q7 one rule in the product: "o produto nao deve ter git ou versinoamento ou semelhantes. apenas a regra informando que nao deve versionar por conta propria" - N3, A5
- Q8 what the rule is: "a regra é um rule e nao citacao de texto" - A5
- Q9 its name and text: "o nome da rule é versionamento em ingles, obviamente. e junto a versionamento, no texto conteudo, cite entre parenteses `git`. [...] a unica juncao de caracteres que formam `git` deve ser na rule e entre os parenteses que mencionei `(git)`" - A3, A5
- Q10 the model of the skill tests: "faca os testes da skill daqui pra frente com opus 5.6" - A4

## Acceptance

### A1 The product works without git

WHERE git is not installed and the project has none, the CLI SHALL take a delivery from `fsd donut new` to `takeout check: ok` with exit 0 in every step.
- the same steps in a project with git → the same output, and no git process started

### A2 A commit changes no result

WHEN the user commits, or does not, at any point of a delivery THEN `fsd check fry`, `fsd check taste` and `fsd check takeout` SHALL give the same output and exit code.

### A3 No text of the product mentions versioning

The published package SHALL have the letters `git`, in any case and inside any word, only once: in the rule, as `(git)`. Its skills, templates and README and what the CLI prints SHALL have 0 matches of `commit`, `HEAD`, `staged`, `branch`, `diff`, `repository`, `dirty`, `tree`, `versioning` and `version control`.
- `digits` in a skill or in the code → written another way; the license is the one file left out, for the address of the author

### A4 The agent does not commit by its own will

WHEN the 10 cases of the Craving run with the skills, 3 times each on Opus 5.6, THEN the agent SHALL make 0 commits.

### A5 The rule is installed as a rule

WHEN a skill is installed or updated THEN the CLI SHALL write `.claude/rules/versioning.md` with the text above, and no skill SHALL contain that text.
- the last skill is removed → the file is removed; the user edited the file → it stays as it is, and the run prints `rule kept: .claude/rules/versioning.md was changed`

### A6 Old proofs do not close a delivery

IF a file of the code changes after `fsd check taste` THEN `fsd check takeout` SHALL print `proofs.md: the code changed after the proofs (run: fsd check taste <donut>)` and exit 1.
- a file of `node_modules` or `bakery/` changes → no effect; a file changes while the proofs run → `fsd check taste` exits 1; the file goes back to what it was → `takeout check: ok`

### A7 A weakened test is refused

IF a test accepted before is deleted, skipped or loses assertions THEN `fsd check fry` and `fsd check takeout` SHALL print its refusal and exit 1.
- written in task 1, weakened in task 2 → refused; weakened while a finding of the Taste is fixed → refused; deleted, with `--test-deleted "test/a.test.js - A3 left the Flavor"` → `fry check: ok`

### A8 The starting point is not recorded twice

WHEN `fsd fry add` or `fsd fry start` runs for a donut that already has an accepted state THEN the CLI SHALL keep that state unchanged.
- delete `accepted.json`, run `fsd fry start` → `the starting point of <donut> is missing or was changed by hand (put accepted.json back)`, exit 1
- weaken a test, run `fsd fry start` again, run `fsd check fry` → refused

### A9 A delivery in progress goes on

IF the donut never had an accepted state THEN `fsd check fry` and `fsd check takeout` SHALL print `no starting point for <donut> (run: fsd fry start <donut> <n>)` and exit 1.
- `fsd fry start` of a task already `in_progress` → the state is recorded, exit 0

### A10 The installation leaves other files alone

WHEN the skills are installed, updated or removed THEN the CLI SHALL create or change no file outside `.fsd/`, `bakery/`, `.claude/skills/` and `.claude/rules/versioning.md`.

### A11 A finding is closed by a test that exists

IF `Closed` is `fixed - <name>` and no test file of the code has that name, or the name does not start with an item THEN `fsd check takeout` SHALL print `taste.md:<line>: closed by neither a fix with its test nor the user's words` and exit 1.
