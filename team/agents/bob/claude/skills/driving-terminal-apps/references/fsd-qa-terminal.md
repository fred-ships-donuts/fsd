# The fsd-qa test terminal in short

- `fsd-qa prep <n>` opens it: 80x24, temporary HOME, the PR's build, the program as `fsd-run`.
- `fsd-qa run <k> "<command>"` starts item k; quotes, `$`, `|`, `>` or several lines go in a file (`--file`).
- `fsd-qa run x "<command>"` explores after `fsd-qa finish`, apart from the acceptance items; `fsd-qa clean` closes the terminal.
- `fsd-qa key <Key…>` named keys; `fsd-qa key --text "<text>"` literal text. Each prints the screen.
- `fsd-qa wait <s>` looks again without a key; `AINDA RODANDO` while the program lives.
- The exit code is `EXIT=n`, from a file written when the program ends; never `echo $?`.
- No terminal of your own: raw `tmux` would run the PR as you, and `tmux send-keys` is denied.
