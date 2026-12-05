---
name: driving-terminal-apps
description: Covers how to drive and observe an interactive terminal program, such as the fsd wizard, through the fsd-qa test terminal. Includes opening the screen in an item, sending named keys and literal text one step at a time, reading and waiting for the screen without a blind key or a fixed sleep, where the exit code comes from, Ctrl+C, TTY versus pipe, and the evidence to keep. Use when a QA item needs a real screen: keys, waiting for the screen, Ctrl+C or TTY versus pipe. Which state to reach before the screen is testing-cli.
---

# Driving terminal apps

The test terminal is the one `fsd-qa prep` opens: 80x24, a temporary HOME, the PR's build, the program running as `fsd-run`. Drive it only through `fsd-qa`. A terminal of your own (raw `tmux`, `script`, `expect`) would run the PR code as you, outside that isolation, and `tmux send-keys` is denied anyway.

## Opening the screen

- `fsd-qa run <k> "fsd init"` starts the program in item k and shows the first screen. `TELA INTERATIVA ou comando demorado` means it is waiting for keys.
- Set the environment in the command itself (`NO_COLOR=1 fsd init`). A longer setup goes in a file: `fsd-qa run <k> --file /tmp/item<k>.sh`.

## Keys and text

- Named keys: `fsd-qa key Down`, `Up`, `Left`, `Right`, `Space`, `Tab`, `Enter`, `Escape`, `BSpace`, `C-c`.
- Literal text: `fsd-qa key --text "<text>"`, so nothing is read as a key name.
- One step at a time: send one key, read the screen it prints, check it against what the item expects, then send the next. Never send a long sequence blind.

## Reading and waiting

- Every `fsd-qa key` prints the screen half a second after the key.
- A screen still changing (a spinner, a step not shown yet): `fsd-qa wait 5` prints it again without sending a key and says `AINDA RODANDO` while the program lives. Repeat it a few times instead of sending a key to see what happens; never `sleep`.
- Judge only a settled screen: two readings in a row that show the same thing.

## Exit codes

- The exit code comes from a file that the test terminal writes when the program ends, never from the screen. `fsd-qa` prints it as `EXIT=n` in the `key` or `wait` that sees the end.
- Text the program prints (even `EXIT=0`) proves nothing. Never `echo $?`: `fsd-qa` refuses it.

## Signals

- Ctrl+C: `fsd-qa key C-c` on the live screen; the item's expected code (130 for fsd) comes in `EXIT=n`.
- A crash or `kill -9` mid-run, or any failure you cannot push the program into from outside: follow `testing-cli`, and when it cannot be done, say so in the verdict and point to the unit test that injects it.

## TTY versus pipe

Run the same command three ways, repeating `fsd-qa run` with the same k: on the screen (`fsd-qa run <k> "fsd update"`), then piped and redirected, from a file because of the `|` and the `>` (`fsd update | cat` and `fsd update > /tmp/out.txt; cat /tmp/out.txt` in `/tmp/item<k>.sh`, run with `--file`). Color, prompts and progress must disappear when stdout is not a TTY. Check with `NO_COLOR=1` and `CI=1` too.

## Evidence

The keys as sent, the settled final screen, `EXIT=n` and the file tree after (`find .fsd nook .claude -maxdepth 3 | sort` in `/tmp/item<k>.sh`, then `fsd-qa run <k> --file /tmp/item<k>.sh`). `fsd-qa` keeps the screen and the exit of each item for the report; after `fsd-qa finish` the terminal stays open for the exploration (`fsd-qa run x`) until `fsd-qa clean`.

<!-- skill-files -->
## Files of this skill

- [`references/fsd-qa-terminal.md`](references/fsd-qa-terminal.md)
