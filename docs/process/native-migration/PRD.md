# PRD: migração completa do time para o nativo

- **Branch:** `feature/native-migration`, uma entrega só, publicada até a `develop`.
- **Base:** `develop` em `1d75b26`, com os branches dos PRs #309 e #312 já dentro.
- **Fonte:** decisões do autor de 2026-11-25 e o estudo de paridade da mesma data (20 perdas, L1 a L20, e 6 contradições, C1 a C6).
- **Documentos:** [SPEC](SPEC.md) · [TASK](TASK.md) · [TEST](TEST.md) · [deprecated-commands](deprecated-commands.md).

## Problema

O time saiu do tmux (uma sessão por painel, um vigia e esperas em `Monitor`) para sessões `--bg` acordadas por um supervisor sem token. A base nova funciona, mas a migração levou só parte do que existia: ninguém vigia o time, cards param sem aviso, comandos falham calados entre papéis e o autor perdeu a visão e o controle.

## Objetivo

Todo comando que o time usava no tmux funciona no nativo, com o mesmo propósito. O que não faz mais sentido está documentado em `deprecated-commands.md`, e o código dele sai. O tmux deixa de existir no time (o terminal de teste do `fsd-qa` é do produto e fica).

## Requisitos

| # | Requisito | Cobre |
|---|---|---|
| R1 | Todo comando do inventário da SPEC tem um destino: **funciona**, **mudou de forma** ou **depreciado**. Nenhum fica sem linha | todos |
| R2 | Turno travado, card parado, falha repetida e PAUSE são vistos e avisados sem token | L2, L3, L4, L6 |
| R3 | O PAUSE por uso liga e desliga sozinho; o PAUSE à mão é sempre do autor | L5 |
| R4 | Um aviso do supervisor acorda o destinatário | "tellKevin" |
| R5 | Uma ação que falha sempre não ocupa a vez dos outros papéis | falhas do #308 |
| R6 | `blocked` resolvido, `decision` nova, conflito, PR sem card e PR de revisor andam sozinhos | L9 a L13 |
| R7 | Uma espera por PR acorda quem espera quando a condição acontece ou deixa de ser possível | #162 |
| R8 | Avisos entre papéis chegam; nenhum comando manda usar outro que é negado | L15, C1 a C4 |
| R9 | O autor vê, conversa, para (com handoff) e religa cada papel por um comando, da máquina dele | L16 a L19 |
| R10 | Worktree e branch mesclados somem sozinhos, sem tocar em trabalho não enviado | L1, L7 |
| R11 | As regras de todos voltam ao texto da sessão nativa | L20 |
| R12 | Nenhuma peça só do tmux continua no repositório | matriz, "DESCARTAR" |
| R13 | Cobertura de testes de 95% ou mais em statements, linhas, branches e funções, as quatro iguais, medida no projeto inteiro (`team/` e `src/` juntos), fora a arte e o layout da UI, com cada arquivo executável contado e sem comentário que mande a cobertura ignorar um trecho | pedido do autor (95%, statements, `src/`, medida global e a proibição: 2026-11-29; arte e layout fora da medida: 2026-11-30) |
| R14 | Testes de integração simulam os agentes trabalhando no supervisor real, com os erros que podem acontecer | pedido do autor |
| R15 | Todo erro que aparecer durante a implementação vira um teste, listado em [TEST](TEST.md#4-erros-da-implementação-r15) | pedido do autor |

## Fora do escopo

- Produto (bloco 7 do estudo), npm, Windows e quem faz a release.
- Religar o time: o `fsd-dispatch` do container fica parado até o autor mandar.
- Evals com modelo real e os 24 casos, adiados pelo autor.

## Pronto quando

1. Cada linha do inventário da SPEC tem teste que prova o destino dela.
2. `npm test`, `npm run test:coverage`, `npm run check:paths` e o `shellcheck` passam.
3. Fora do "Pronto quando" (autor, 2026-12-07): a cobertura foi para o backlog (#316, #317, #318).
4. Nenhum papel navega pelo terminal tecla a tecla, porque isso gasta token: o `fsd-qa key` fica no código, mas desativado. O Bob e o Stuart conferem o assistente por roteiro (#320), e cada um cria o seu a partir da issue (com o PRD e os documentos ligados a ela), sem ver o do outro nem receber instrução de outro agente. O roteiro do Bob é bem mais detalhado e profundo que o do Stuart: cobre todas as possibilidades, sem repetir caso equivalente sem um motivo explícito (" " e "abacate" são casos diferentes; "abacate" e "banana" são o mesmo tipo de entrada, então um basta).
