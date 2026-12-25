# 🍩 FSD Glossary

## Purpose

This document defines the terminology used by FSD.

Some terms represent FSD concepts and may map to existing technical implementations.

For architecture details, see:

`FSD-ARCHITECTURE.md`

---

| Term | Meaning |
|---|---|
| Agent | Technical AI worker |
| Baker | FSD terminology for Agent |
| Skill | Executable capability |
| Recipe | Workflow definition |
| Cookbook | Collection of Recipes (`bakery/cookbook/`) |
| Dough | FSD principles and foundation (see `FSD-DOUGH.md`) |
| Kitchen | Conceptual project preparation layer: the project rules, settings, context and decisions (`bakery/kitchen/`); the documents of a delivery live in its donut folder |
| Bench | Active workspace directory for donut folders |
| Oven | Execution environment where Recipes run; decides nothing |
| Expediter (Expo) | Calls the work in order and never judges: in the team, reads the Tickets and calls the Jobs in the order of the Recipe; in the product, the `fsd-expediter` skill runs the first broken stage of a donut's chain |
| Chef | Human owner of the project; outside the line except for Admission, PAUSE and resume |
| Donut | One delivery: what is ordered in the Craving and handed over at the Takeout, with everything it produces |
| Rack | Showcase layer for finished work |
| Task | A `fry/<NN>-<slug>.yaml` in a donut folder; the unit the agent starts and finishes |
| Fridge | Archiving and long-term storage layer |
| Craft | Baker specialization description |
| Context | Information provided during execution |
| bakery/ | User-facing workspace directory |
| .fsd/ | Internal system directory (execution state) |

---

## Document chain

Each donut moves through six documents and a closing gate. Each one answers one question and points to the exact section of the one before it.

| Donut name | Plain name | Owner | Question it answers |
|---|---|---|---|
| Craving | PRD | PM | What problem, for whom, what result, what is out? |
| Flavor | SPEC | PM + Architect | What exact behavior: inputs, outputs, messages, edge cases? |
| Rise | TECH REVIEW | Architect | Is the specified behavior feasible, what are the risks and the discarded alternatives? |
| Prep | PLAN | Architect | In what order do we deliver, and which files change? |
| Fry | TASK | Dev | What is one executable, verifiable task? |
| Taste | QA REVIEW | QA | Does the real app meet the acceptance criteria? |
| Takeout | closing gate | Dev + QA | Is the donut done and checked, ready to hand over? |

The Fry is made of tasks, one `fry/<NN>-<slug>.yaml` per Prep item. Each document keeps its Donut name as the file name and starts with the plain name (`# Craving (PRD): <title>`), so an agent that opens it knows the stage. Paths are in `FSD-DIRECTORY-STRUCTURE.md`.

---

## Team terms

| Term | Meaning |
|---|---|
| Donut | One issue = one card = one PR |
| Station | A stop of the chain with its owner Baker (1 Product … 5 Merge) |
| Bake time | Time ceiling of a Station |
| Ticket | Typed record of every action and interaction |
| Job | What the Expo gives a Baker in one turn |
| Fry (team usage) | One verifiable commit of the Donut branch, at most 30 min |
| Fix | Commit that corrects a delivered Fry, at most 10 min |
| Gate | Automatic adversarial attack on a judgment Ticket |
| Query | Typed question between Bakers about the current card |
| Answer | Grounded answer to a Query |
| Heard | The asker accepts the Answer (or the deadline passes) |
| Send back | The asker returns the Answer with a reason |
| Re-route | The asked Baker sends the Query to the right Baker, once |
| Call | The single message Ticket, with three types: Fire, Up, Heads up |
| Fire | A Baker asks another for an action with a deadline |
| Up | Closes a Fire |
| Heads up | Informs only; `to: chef` reaches the Chef |
| Proof | A Baker waits for a PR condition, up to 15 min |
| 86 | Issue closed without merge (`86ed` is its final state) |

---

## Term Notes

### Baker

A Baker is the FSD representation of an AI Agent.

The term describes the role and identity of the worker.

It does not necessarily replace the technical implementation.

---

### Craft

Craft describes what a Baker specializes in.

Craft is descriptive.

Skills define execution capabilities.

---

### Skill

A Skill represents an action or capability that can be executed.

Skills should remain focused and reusable.

The word has two senses in this project: the executable capability of a Baker (architecture) and a skill of the AI assistant that the `fsd` CLI installs (CLI specification). Both follow the same format.

---

### Recipe

A Recipe defines a workflow.

It describes how different capabilities are combined to produce a result. Recipes live in the Cookbook.

---

### Bench

The Bench is the active workspace directory (`bakery/bench/`) where donut folders (`prep.md` and tasks) reside while they are worked on. It does not store logs or execution state.

---

### Fridge

The Fridge (`bakery/fridge/`) is the cold storage and archiving layer used to preserve archived donut folders and past work. It does not store logs or execution state.

---

### Cookbook

The Cookbook is the directory `bakery/cookbook/`. It contains the Recipes (declarative workflows) of the project.

---

### Dough

The Dough is the set of principles that guide FSD decisions. See `FSD-DOUGH.md`.

---

### Task

A task is a `fry/<NN>-<slug>.yaml` file in a donut folder. It has a `title`, a `status` (`pending`, `in_progress`, `done` or `skipped`) and an optional `description`. It is the unit the agent starts and finishes (`fsd fry start|done|skip`).

---

### Oven

The Oven is the execution environment where Recipes run. It decides nothing. Its runtime state lives in `.fsd/oven/`.

---

### Expediter (Expo)

The Expediter, Expo for short (the kitchen's expediter at the pass), calls the work in order and applies written rules only; it never judges. The word has two senses in this project: in the team, the Expo reads the Tickets and calls the Jobs in the order of the Recipe; in the product, the `fsd-expediter` skill reads a donut's chain from its files and the `fsd check` gates, runs the skill of the first broken stage and stops at each decision of the user.

---

### Chef

The Chef is the human owner of the project. The Chef stays outside the line except for Admission, PAUSE and resume.

---

### Rack

The Rack (`bakery/rack/`) is the showcase layer where completed donut folders (`status: done`) are placed for review.

---

### bakery/ and .fsd/

`bakery/` is the user-facing workspace (`kitchen/`, `bench/`, `cookbook/`, `bakers/`, `rack/`, `fridge/`). `.fsd/` is the internal system directory (`oven/`, `cache/`, `logs/`).

---

### Donut

A Donut is one delivery: the customer orders it in the Craving and receives it at the Takeout. Every stage makes that one donut. Its folder is `bakery/<dir>/<donut>/`, and it holds what the delivery produces, for example:

- source code;
- documentation;
- plans;
- reports.

---

### Context

Context is the information available during execution.

Good context should be relevant, focused, and intentional.


---
🍩 Bake small.  
🍩 Ship often.  
🍩 Keep improving.