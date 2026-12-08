# TEST: migração completa do time para o nativo

## 1. Camadas
| Camada | O que prova | Onde |
|---|---|---|
| Unitário | regra pura, cada borda | `team/bin/<nome>.test.mjs` |
| Comando | o executável real, por processo, com GitHub, quadro e claude falsos | `team/bin/<nome>-cli.test.mjs` |
| Integração | supervisor real e agentes simulados que agem, erram, travam e morrem | `team/bin/native-team-*.test.mjs` |
| Container | usuários, permissões e serviços | `simulate-container` |

## 2. Cobertura (R13)
Piso de 95% em statements, linhas, branches e funções, as quatro iguais, conferido no CI. A medida é global: `team/` e `src/` contam juntos, num número só. Arquivo executável ou módulo que nenhum teste carrega conta como 0%.

A arte e o layout da UI ficam fora da medida, porque a regra do projeto é não testá-los ([ARQUITETURA](../../ARQUITETURA.md#tests), `writing-unit-tests`): `src/cli/ui/art/`, `src/cli/ui/hero/`, `src/cli/ui/components/`, `src/cli/ui/screens/`, `src/cli/ui/App.tsx`, `src/cli/ui/layout.ts` e `src/cli/ui/theme.ts`. A exclusão é a lista de caminhos no `test:coverage` (`--test-coverage-exclude`), nunca comentário no código. O resto de `src/cli/ui/` (`run.ts`, `labels.ts`, `terminal/`) continua contado. Decisão do autor de 2026-11-30.

Comentário que manda a cobertura ignorar um trecho (`node:coverage ignore`, `c8 ignore`, `istanbul ignore`) é proibido, e o CI falha se aparecer. Código que nenhuma entrada alcança é apagado, e o resto é testado. Decisões do autor de 2026-11-29: o piso de 95% igual para as quatro métricas, statements incluído, `src/` dentro da regra, a medida global e a proibição.

Com a cobertura do V8 (node e c8), statements e linhas saem quase iguais: os dois vêm dos mesmos trechos executados. Só a instrumentação do Istanbul (nyc) conta cada comando à parte.

Ponto de partida, com `src/` junto: 86,1% · 75,5% · 82,1%, 759 testes.

Medição global de 2026-11-29, no `22a4798`, pelo c8 com `--all` sobre os 908 testes (statements · linhas · branches · funções): **65,0% · 65,0% · 89,3% · 90,6%**. Branches e funções estão otimistas: o c8 não conta os de arquivo que nenhum teste carrega. Também não credita as execuções feitas em cópias de `team/` (a fixada do supervisor, os clones): o `team/setup/coverage` dá 98,4% de linhas para `team/`, e o c8, perto de 96%. Para o piso de 95%, faltam cerca de 4.000 linhas cobertas, quase todas em `src/`.

Por pasta, no mesmo commit (linhas · branches · funções):

- `team/`, pelo `team/setup/coverage`: 98,4% · 91,1% · 97,9%, já acima do piso no total. Dos 101 arquivos, 50 ficam abaixo de 90% em alguma das três métricas, quase sempre em branches.
- `src/`, pelo c8 com `--all`: 28,3% de linhas. Dos 69 arquivos, 45 não são carregados por nenhum teste: a UI inteira, o assistente, os comandos e o `core/`. O c8 não conta branches nem funções de arquivo não carregado, então os 74,0% de branches e 66,0% de funções que ele mostra são otimistas. É aqui que está o trabalho da T7.3.

## 3. Cenários dos agentes simulados (R14)
| # | Cenário | Esperado |
|---|---|---|
| S1 | card S do Backlog ao merge, sem ninguém | Done, um PR, duas aprovações |
| S2 | card L com passagem da Mel | Done |
| S3 | Bob pede mudança, Stuart corrige | volta a In Review e chega a Done |
| S4 | agente trava no meio do turno | sessão parada, tarefa volta, Kevin avisado |
| S5 | agente trava sempre na mesma tarefa | alerta ao autor, tarefa retida, outros seguem |
| S6 | sessão morre (daemon cai, linha sobra) | próximo turno abre |
| S7 | `claude` falha sempre para um papel | os outros trabalham; avisos na 3ª e na 10ª |
| S8 | GitHub fora e volta | rodada falha e diz; nada duplica |
| S9 | quadro devolve lixo | rodada falha, nenhuma ação |
| S10 | conflito depois das aprovações | volta ao autor do PR e chega a Done |
| S11 | PR da Mel | Bob e Kevin revisam; merge |
| S12 | PR sem card | revisado e mesclado |
| S13 | `blocked` destravado e `decision` nova | Kevin acorda uma vez |
| S14 | limite de uso no meio | PAUSE, volta, trabalho segue; PAUSE à mão fica |
| S15 | supervisor morre entre gravar e chamar | não duplica turno |
| S16 | agente termina sem entrega | cobrado 3 vezes, Kevin avisado, lease devolve |
| S17 | mensagem para quem trabalha, ocioso, desligado e parado | chega a cada um pelo caminho certo |
| S18 | espera por PR cumprida e impossível | quem esperava acorda com o motivo |
| S19 | impasse em ciclo | juiz uma vez |
| S20 | `fsd-stop --all` no meio do trabalho | fecha com handoff; nada só no disco |
| S21 | contexto cheio | fim do dia e conversa nova (out of the tests until #332) |
| S22 | limpeza com trabalho não enviado | nada se perde |
| S23 | JSON corrompido em cada arquivo de estado | a rodada segue ou diz por quê |
| S24 | dois supervisores | um só trabalha |

## 4. Erros da implementação (R15)
Cada erro encontrado ao implementar, com o teste que o segura.

| # | Erro | Teste |
|---|---|---|
| E1 | Um turno que sempre falha contava como ocupado e parava a fila inteira (as 3 h do #308) | `fsd-dispatch-cli`: "a turn that always fails… the others work meanwhile" |
| E2 | `tasks.json` apagado no meio da rodada voltava na gravação do turno seguinte | `fsd-dispatch-loop`: "a task taken away in the middle of a round" |
| E3 | Mensagem posta na caixa no fim de um turno não acordava ninguém | `fsd-dispatch-cli`: "a message left in the box" |
| E4 | `null` (JSON válido) num arquivo de estado derrubava toda rodada, para sempre | `fsd-dispatch-cli`: "corrupt state files of the watch" |
| E5 | A primeira vez em que o papel é visto escondia um turno já parado | `fsd-vigil`: "a primeira vista não esconde" |
| E6 | Merge recusado pelo portão era dado como feito, a cada minuto, calado | `fsd-dispatch-cli`: "a merge the gate refuses" |
| E7 | Leitura de uso sem hora de volta segurava o time para sempre | `fsd-dispatch-cli`: "usage: over the limit" |
| E8 | PAUSE por uso ligava e nada o desligava; `resets_at` em segundos era lido como data | `fsd-dispatch-cli`: "usage: over the limit" |
| E9 | `UNKNOWN` do GitHub no meio do recálculo alternava a chave da tarefa e duplicaria a correção | `fsd-triggers`: "stickyConflicts"; `fsd-dispatch-cli`: "while GitHub computes" |
| E10 | A correção de um PR da Mel contava como card do Stuart e segurava o card novo dele | `fsd-dispatch-cli`: "a correction of Mel does not hold" |
| E11 | Uma falha no meio dos gatilhos engoliria o pedido de decisão | `fsd-dispatch-cli`: "blocked solved and decision asked" |
| E12 | `fsd-wait any` do Kevin mostrava as reservadas (#39): `backlog` é caso e nome de coluna, e valia a coluna | `fsd-wait`: "any: what matters to each role" |
| E13 | Comandos rodados pelo supervisor como Kevin gravariam no outbox do Kevin com outro dono, e o aviso seria recusado | `fsd-notify`: "from the author and from the supervisor" |
| E14 | Avisos de comando passariam a abrir um turno pago cada um | `fsd-dispatch-cli`: "a quiet message opens no turn" |
| E15 | CI vermelho depois da revisão não avisava ninguém | `fsd-dispatch-cli`: "red CI wakes the author" |
| E16 | Um branch de documento do Kevin com card moveria o card e daria a tarefa ao Stuart | `native-roles`: "Kevin and Mel open only a documents branch" |
| E17 | Um teste lia o transcript real da máquina (`~/.claude`) | `fsd-usage`: "fsd-restart reads $FSD_STATE/PAUSE" |
| E18 | Conversa estourada: o papel ficava preso nela para sempre (o catálogo do tmux tinha "estourou → reinicia") | `fsd-dispatch-cli`: "overflow"; `fsd-messenger`: "StopFailure" |
| E19 | Turno que acaba em erro da API deixava a tarefa parada por 2 h (o tmux empurrava em 5 min) | `fsd-dispatch-cli`: "nudge" |
| E20 | Nova revisão pedida no mesmo commit (`fsd-pr reply`) não virava tarefa | `fsd-dispatch-cli`: "a review asked again" |
| E21 | Empurrar um papel com o estado do hook ilegível cortaria um turno vivo | `fsd-dispatch-loop`: "nudgeTasks" |
| E22 | O supervisor e o `fsd-stop` gravavam o `sessions.json` inteiro, e um apagava o outro | `fsd-stop`: "two processes writing" |
| E23 | A transcrição de um papel passa de 1 MB e o `spawnSync` a cortava | `maxBuffer` em `fsd-session.mjs`, coberto pelo `fsd-stats` |
| E24 | Módulo `.mjs` não é executável: `fsd-usage.mjs status` da máquina falharia no container | `fsd-host`: "relay: every command" |
| E25 | Um papel mudaria o próprio limite de contexto gravando `agents.local.json` na pasta de estado dele | `fsd-local`: "in the container the local file is the root's" |
| E26 | Caminho com espaço virava `%20` em `fsd-session.mjs` e derrubava `fsd-watch`, `fsd-stats` e `fsd-session` | `spaces.test.mjs` |
| E27 | Logo depois do push a API ainda dá o commit antigo: o card ficava em Changes Requested e a correção era pedida de novo | `native-team`: S3, S10; `fsd-dispatch-cli`: "a correction that was sent" |
| E28 | `fsd-merge` ignorava o `FSD_GH` e chamaria o GitHub real num teste | `native-team`: S1 |
| E29 | `cat <<< x` era lido como heredoc e escondia do hook os comandos das linhas seguintes | `fsd-hooks`: "tokenize" |
| E30 | Uma instalação do motor do `fsd-map` que falhava deixava a trava por 10 min, e os outros agentes desistiam | `fsd-tools`: "another version is reinstalled" |
| E31 | `check-paths x` aceitava o argumento errado; `fsd-judge` ignorava o `FSD_GH` | `fsd-tools`: "check-paths", "fsd-judge" |
| E32 | Um comentário sem `body` no PR derrubava o `fsd-qa prep` com `FSD_QA_REDO` | `fsd-qa`: "session: prep, run, wait" |
| E33 | `fsd-release` ignorava o `FSD_GH` e chamaria o GitHub real num teste | `fsd-release-cli`: "plan and prepare", "rollback" |
| E34 | `fsd-release audit verify` não acusava adulteração da última entrada nem o corte do fim do arquivo: nenhuma linha seguinte guardava o hash dela | `fsd-release-publish`: "the head of the chain is anchored"; `fsd-release-cli`: "publish" |
| E35 | `check-docs` cobrava a documentação de arquivos que só chegaram por merge da `develop` (trabalho de outra tarefa) | `fsd-tools`: "check-docs" |
| E36 | `team/setup/format` foi commitado fora do próprio formato: o check só vê arquivos do git, e ele ainda não estava | `fsd-tools`: "format" |
| E37 | Os jobs obrigatórios do CI estavam escritos à mão em 9 lugares (fake-agent e testes); `format` e `docs` em `REQUIRED_CI` deixaram o CI falso pendente. Agora todos vêm de `REQUIRED_CI` | `native-team`: S1–S16b; `fsd-column`, `fsd-wait`, `fsd-dispatch-cli` |
| E38 | `skill-triggers` contava como "nenhuma" a chamada que terminou num `result` de erro (cota esgotada): uma rodada inteira de 90 casos voltou zerada sem acusar erro | `skill-triggers`: "a failed call exits 1" |
| E39 | `skill-triggers` simulava o meio da tarefa sem dizer que o start já tinha rodado: o modelo recomeçava pelo `fsd-arq start` ou `fsd-review start`, e o passo certo contava como "agiu sem skill" | `skill-triggers`: "the prompt is the real task card" |
| E40 | Com a leitura obrigatória nas skills de workflow, `skill-triggers` contava como "agiu sem skill" o `fsd-issue show` que a própria regra pede; uma primeira ação só de leitura agora fica fora da conta | `skill-triggers`: "a read-only first action is a read" |
| E38 | O K18 procurava a resposta do juiz na caixa do Kevin, mas desde a T1.1 o supervisor grava um aviso que acorda em `dispatch/notices/`: o `simulate-container` falhava com o supervisor certo | `k-checks`: K18 "R28: a resposta do juiz chega ao Kevin" |
| E39 | `skill-triggers` simulava o meio da tarefa sem dizer que o start já tinha rodado: o modelo recomeçava pelo `fsd-arq start` ou `fsd-review start`, e o passo certo contava como "agiu sem skill" | `skill-triggers`: "the prompt is the real task card" |
| E40 | Com a leitura obrigatória nas skills de workflow, `skill-triggers` contava como "agiu sem skill" o `fsd-issue show` que a própria regra pede; uma primeira ação só de leitura agora fica fora da conta | `skill-triggers`: "a read-only first action is a read" |
| E39 | Um `gh` que sai sem ler a entrada fazia o `spawnSync` do `fsd-alert` dar `EPIPE`, e o `EPIPE` escondia o motivo que o `gh` escreveu: o teste falhava às vezes, só com a suíte inteira | `fsd-commands`: "fsd-alert: toast, notify-send, file and the issue" |
| E40 | Com a leitura obrigatória nas skills de workflow, `skill-triggers` contava como "agiu sem skill" o `fsd-issue show` que a própria regra pede; uma primeira ação só de leitura agora fica fora da conta | `skill-triggers`: "a read-only first action is a read" |
