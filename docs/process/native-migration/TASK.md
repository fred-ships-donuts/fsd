# TASK: migração completa do time para o nativo

Uma linha por tarefa; marcada no commit que a entrega. Cada etapa termina com testes passando e um handoff.

## Etapa 0. Documentos
- [x] T0.1 PRD, SPEC, TASK, TEST e `deprecated-commands.md`

## Etapa 1. Vigiar (R2, R3, R4, R5)
- [ ] T1.1 Avisos do supervisor que acordam
- [ ] T1.2 Turno travado
- [ ] T1.3 Falha repetida e espera entre tentativas
- [ ] T1.4 PAUSE por uso liga e desliga
- [ ] T1.5 Card parado e time parado
- [ ] T1.6 Alerta ao autor
- [ ] T1.7 Serviços mortos fora do container

## Etapa 2. Mover sozinho (R6, R7)
- [ ] T2.1 `blocked` e `decision`
- [ ] T2.2 Conflito com a `develop`
- [ ] T2.3 PR sem card
- [ ] T2.4 PR de revisor
- [ ] T2.5 Esperas com condição

## Etapa 3. Papéis sem contradição (R8, R11)
- [ ] T3.1 `fsd-notify`, `fsd-inbox`, `L.notify`
- [ ] T3.2 `fsd-wait`
- [ ] T3.3 `fsd-restart`
- [ ] T3.4 Permissões: Kevin e Mel (docs), Kevin (revisão), Mel (issue)
- [ ] T3.5 `fsd-qa run` (#310)
- [ ] T3.6 Textos: guards, redirects, `team.session.md`, skills, `fsd-queue`, `fsd-pr`

## Etapa 4. Autor no controle (R9)
- [ ] T4.1 `fsd-host`
- [ ] T4.2 `fsd-stop`
- [ ] T4.3 `fsd-agent`
- [ ] T4.4 `fsd-watch` e `fsd-stats`
- [ ] T4.5 `fsd-progress`, `fsd-alert`, `fsd-usage`, `fsd-notify` da máquina

## Etapa 5. Limpeza (R10)
- [ ] T5.1 Verbo `cleanup` e `fsd-cleanup` por papel
- [ ] T5.2 Supervisor chama no prazo

## Etapa 6. Apagar o tmux (R12)
- [ ] T6.1 Módulos, serviços, timers e textos
- [ ] T6.2 `simulate-envs`, `k-checks` e Dockerfile
- [ ] T6.3 README, CONTRIBUTING e `deprecated-commands.md`

## Etapa 7. Provar (R13, R14, R15)
- [ ] T7.1 Cada executável contado na cobertura
- [ ] T7.2 Agentes simulados no supervisor real
- [ ] T7.3 90% em linhas, branches e funções de `team/`; piso no CI
- [ ] T7.4 Simulação em container
