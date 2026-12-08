# TASK: migração completa do time para o nativo

Uma linha por tarefa; marcada no commit que a entrega. Cada etapa termina com testes passando e um handoff.

## Etapa 0. Documentos
- [x] T0.1 PRD, SPEC, TASK, TEST e `deprecated-commands.md`

## Etapa 1. Vigiar (R2, R3, R4, R5)
- [x] T1.1 Avisos do supervisor que acordam
- [x] T1.2 Turno travado
- [x] T1.3 Falha repetida e espera entre tentativas
- [x] T1.4 PAUSE por uso liga e desliga
- [x] T1.5 Card parado e time parado
- [x] T1.6 Alerta ao autor
- [x] T1.7 Serviços mortos fora do container

## Etapa 2. Mover sozinho (R6, R7)
- [x] T2.1 `blocked` e `decision`
- [x] T2.2 Conflito com a `develop`
- [x] T2.3 PR sem card
- [x] T2.4 PR de revisor
- [x] T2.5 Esperas com condição

## Etapa 3. Papéis sem contradição (R8, R11)
- [x] T3.1 `fsd-notify`, `fsd-inbox`, `L.notify`
- [x] T3.2 `fsd-wait`
- [x] T3.3 `fsd-restart`
- [x] T3.4 Permissões: Kevin e Mel (docs), Kevin (revisão), Mel (issue)
- [x] T3.5 `fsd-qa run` (#310)
- [x] T3.6 Textos: guards, redirects, `team.session.md`, skills, `fsd-queue`, `fsd-pr`

## Etapa 4. Autor no controle (R9)
- [x] T4.1 `fsd-host`
- [x] T4.2 `fsd-stop`
- [x] T4.3 `fsd-agent`
- [x] T4.4 `fsd-watch` e `fsd-stats`
- [x] T4.5 `fsd-progress`, `fsd-alert`, `fsd-usage`, `fsd-notify` da máquina

## Etapa 5. Limpeza (R10)
- [x] T5.1 Verbo `cleanup` e `fsd-cleanup` por papel
- [x] T5.2 Supervisor chama no prazo

## Etapa 6. Apagar o tmux (R12)
- [x] T6.1 Módulos, serviços, timers e textos
- [x] T6.2 `simulate-envs`, `k-checks` e Dockerfile
- [x] T6.3 README, CONTRIBUTING e `deprecated-commands.md`

## Etapa 7. Provar (R13, R14, R15)
- [ ] T7.1 (adiada, issue #316, só quando o autor mandar) Cada executável e módulo contado na cobertura, em `team/` e em `src/` (o que nenhum teste carrega conta como 0%)
- [x] T7.2 Agentes simulados no supervisor real
- [ ] T7.3 (adiada, issue #317, só quando o autor mandar; o piso atual do CI está suspenso) 95% em statements, linhas, branches e funções, medidos no projeto inteiro (`team/` e `src/` juntos, fora a arte e o layout da UI); piso no CI; o CI falha com comentário de ignorar trecho na cobertura
- [x] T7.4 Simulação em container
