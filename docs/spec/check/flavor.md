# fsd check

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

`fsd check` confere uma etapa da cadeia (`docs/GLOSSARY.md#document-chain`) com um script, não com o julgamento do agente. Nesta versão ele tem duas etapas: `taste` e `step`. As duas rodam só em Unix (Linux e macOS): no Windows, saem com `fsd check runs on Unix only for now`. Não são interativas (não exigem TTY), rodam no escopo de projeto (`<cwd>`, sem procurar diretórios acima), escrevem as mensagens em inglês e saem com exit 0 quando tudo passou e com exit 1 quando algo falhou. Um erro de uso também sai com exit 1, em stderr, e termina com o comando que resolve, como em `fsd task`.

A ideia vem das skills `tlc-implement` e `tlc-spec-driven` do agent-skills (Tech Leads Club, CC-BY-4.0), portadas para node e adaptadas aos documentos do fsd. A atribuição fica no cabeçalho dos módulos portados.

### `fsd check taste <task>`

Prova cada item de aceite do Flavor rodando os testes do projeto, e grava o resultado em `nook/bench/<task>/proofs.md`.

- **Itens:** os títulos `### A<n> …` de `nook/kitchen/<task>/flavor.md`. Sem esse arquivo, ou com ele sem nenhum `A<n>`, o comando sai com `no acceptance items in nook/kitchen/<task>/flavor.md (run: write the Flavor first)`.
- **Provas:** a seção `## Proofs` de `nook/bench/<task>/plan.md` (o Tray). Fora de bloco cercado (```), ela tem dois tipos de linha:
  - `Run <nome>: \`<comando>\``: um comando do projeto, rodado uma vez;
  - `A<n>: <prova>`: uma linha por prova; um item pode ter várias. A prova é `run <nome> | <palavras>` ou um comando solto entre crases.
- **Regra da prova:**
  - uma prova `run` passa quando todas as palavras depois do `|` aparecem, nessa ordem, numa mesma linha da saída do `Run` (stdout e stderr, sem códigos ANSI);
  - se as palavras não aparecem, o resultado é `fail` quando o exit do `Run` é diferente de 0 e `no test ran` quando é 0 (um filtro que não selecionou nada, ou um teste renomeado);
  - um comando solto passa com exit 0;
  - um `Run` com exit diferente de 0 é uma falha à parte, mesmo que as palavras de um item apareçam.
- **Cobertura:** um `A<n>` do Flavor sem prova sai como `no proof`. Uma prova de um `A<n>` que não existe no Flavor sai como `unknown item`. Uma prova `run` com nome sem linha `Run` sai como `no such run`.
- **Execução:** cada comando roda uma vez, um de cada vez, na raiz do projeto, no `/bin/sh` e sem timeout.
- **Árvore:** com `git`, o arquivo registra o `HEAD` curto. Um arquivo modificado ou novo fora de `nook/` deixa o resultado em falha (`tree dirty: <até 5 caminhos>`): as provas valem para um commit. Fora de um repositório git, o `HEAD` sai `none` e a árvore não é conferida.
- **`proofs.md`:** é regravado inteiro a cada execução, por troca atômica. Contém:
  - `**HEAD**`, `**Tree**`, `**Shell**` e `**Result**: <n> pass, <n> fail`;
  - uma tabela `| Item | Proof | Result |`;
  - as últimas 15 linhas da saída de cada comando.

  O Taste (`taste.md`) cita esse arquivo, sem copiar.
- **Saída:** na tela, o `HEAD`, a árvore, o resultado e uma linha por falha. O registro completo é o `proofs.md`, que a skill lê.
- A task precisa estar no `bench`. Fora dele, ou inexistente, ou inválida, o comando sai com as mesmas mensagens de `fsd task` (`task <task> is not in nook/bench: …`, `task <task> not found …`).

### `fsd check step`

Recusa um commit que enfraquece testes. Ele confere o que o `git commit` levaria: as mudanças staged, as rastreadas ainda não staged e os arquivos novos, contra o `HEAD`. Com `--staged`, confere só o staged, para uso num hook `pre-commit`. Os caminhos sob o `nook/` do projeto ficam de fora: os documentos da cadeia não são código.

- **Arquivo de teste:** caminho com pasta `test/`, `tests/`, `__tests__/` ou `e2e/`, ou nome terminado em `.test.<ext>`, `.spec.<ext>`, `_test.<ext>` ou `test_*.py`.
- **Recusas**, cada uma numa linha `<arquivo>[:<linha>]: <motivo>`:
  - um arquivo de teste apagado (`test file deleted`), salvo quando a mensagem do commit tem `Test deleted: <caminho> - <motivo>`;
  - um marcador de pular ou isolar adicionado num teste: `.skip(`, `.only(`, `.skipIf(`, `.each` depois de `skip`/`only`, `xit(`, `xdescribe(`, `xtest(`, `fit(`, `fdescribe(`, `pending(`, `@pytest.mark.skip`, `@pytest.mark.xfail`, `@unittest.skip`, `t.Skip(`, `@Disabled`, `@Ignore` (`test skipped or isolated: <trecho>`);
  - uma supressão adicionada em qualquer arquivo sem issue ou link na mesma linha: `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, `# noqa`, `# type: ignore`, `nolint`, `@SuppressWarnings`, `rubocop:disable`, `biome-ignore`, `pylint: disable`, `NOSONAR` (`suppression without an issue or link: <trecho>`). Uma URL, `#<número>` ou `ABC-123` na linha conta como justificativa;
  - menos asserções nas linhas adicionadas aos arquivos de teste do que nas removidas (`test files: assertions dropped: <removidas> removed, <adicionadas> added`, sem arquivo). Por isso um teste movido de um arquivo para outro não conta. Conta cada asserção, não cada linha: `assert…`, `expect(`, `.should`, `t.Error(`, `t.Fatal(`, `require.<x>(` e `assertThat`.
- **Mensagem:** `--message <texto>` ou `--message-file <caminho>` (o arquivo que o git passa ao hook `commit-msg`). Ela só serve para o `Test deleted:`. O formato da mensagem é convenção de cada projeto e não é conferido.
- Fora de um repositório git, o comando sai com `not a git repository (run: git init)`.
- Sem recusa, imprime `step check: ok`.

### As skills

- **`fsd-tray`:** o template ganha a seção `## Proofs`, com uma linha `A<n>` para cada item do Flavor, e a skill passa a pedir isso.
- **`fsd-step`:** um commit por Step, e `fsd check step` antes de cada commit.
- **`fsd-taste`:** roda `fsd check taste <task>` e cita o `proofs.md`. Depois, um **Verifier** (um subagente novo, que não escreveu o código) lê o diff contra o Flavor e confirma cada suspeita grave com uma prova descartável. O que não foi confirmado vira nota, não falha.

## Inputs

- `fsd check taste <task>`: `<task>` é o slug de uma task do `bench` (as regras de nome são as de `docs/spec/task-files/flavor.md#45-tasks-no-nook`).
- `fsd check step [--staged] [--message <texto> | --message-file <caminho>]`.

## Outputs and messages

- `nook/bench/<task>/proofs.md` (só o `taste`).
- `taste`: `HEAD: <sha|none>`, `Tree: clean|dirty - …`, `Result: <n> pass, <n> fail`, e uma linha `  A<n>: <resultado> - <prova>` por falha.
- `step`: `step check: ok`, ou uma linha por recusa e `step check: <n> problem(s)`.

## Edge cases

- Um bloco cercado dentro de `## Proofs` é exemplo e não conta.
- Dois `Run` com o mesmo comando rodam uma vez só.
- Saída com crases triplas: no `proofs.md`, elas viram `'''` para não fechar o bloco.
- Um `plan.md` sem `## Proofs` faz todo `A<n>` sair como `no proof`.
- Num repositório sem commit (sem `HEAD`), o `step` não tem com o que comparar e imprime `step check: ok (no HEAD to compare with)`.
- A linha que nomeia um marcador (a própria regra, um exemplo num doc) também é conferida: ela leva o issue na mesma linha.

## Acceptance

### A1 `fsd check taste <task>` passa um item quando a linha esperada aparece na saída de um `Run` verde, e grava em `proofs.md` o `HEAD`, a árvore, o resultado e a tabela com uma linha por prova.
### A2 Um `Run` verde sem a linha esperada dá `no test ran`; um `Run` vermelho dá `fail` no item e uma linha de falha do próprio `Run`; um comando solto passa só com exit 0.
### A3 Um `A<n>` do Flavor sem prova dá `no proof`, uma prova de item que não existe dá `unknown item`, um `run` sem a linha `Run` dá `no such run`, e qualquer um deles deixa o exit em 1.
### A4 Um arquivo modificado fora de `nook/` deixa o `taste` com exit 1 e `Tree: dirty`, mesmo com todas as provas verdes.
### A5 Uma task fora do `bench` ou sem itens no Flavor faz o `fsd check taste` sair com exit 1 e a mensagem com o comando que resolve.
### A6 `fsd check step` recusa um teste apagado (salvo com `Test deleted: <caminho> - <motivo>` na mensagem), um `.skip(`/`.only(` adicionado, uma supressão sem issue ou link e uma queda no total de asserções, cada um com `<arquivo>[:<linha>]: <motivo>` e exit 1.
### A7 `fsd check step` sai com exit 0 e `step check: ok` quando um teste só muda de arquivo, e `--staged` ignora as mudanças que não estão staged.
### A8 Os templates e as skills `fsd-tray`, `fsd-step` e `fsd-taste` pedem a seção `## Proofs`, o `fsd check step` antes do commit e o `fsd check taste` seguido do Verifier.
