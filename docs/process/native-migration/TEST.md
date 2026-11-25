# TEST: migração completa do time para o nativo

## 1. Camadas
| Camada | O que prova | Onde |
|---|---|---|
| Unitário | regra pura, cada borda | `team/bin/<nome>.test.mjs` |
| Comando | o executável real, por processo, com GitHub, quadro e claude falsos | `team/bin/<nome>-cli.test.mjs` |
| Integração | supervisor real e agentes simulados que agem, erram, travam e morrem | `team/bin/native-team.test.mjs` |
| Container | usuários, permissões e serviços | `simulate-container` |

## 2. Cobertura (R13)
Piso de 90% em linhas, branches e funções de `team/`, conferido no CI. Arquivo executável que nenhum teste carrega conta como 0%. Ponto de partida, com `src/` junto: 86,1% · 75,5% · 82,1%, 759 testes.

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
| S21 | contexto cheio | fim do dia e conversa nova |
| S22 | limpeza com trabalho não enviado | nada se perde |
| S23 | JSON corrompido em cada arquivo de estado | a rodada segue ou diz por quê |
| S24 | dois supervisores | um só trabalha |

## 4. Erros da implementação (R15)
Cada erro encontrado ao implementar, com o teste que o segura.

| # | Erro | Teste |
|---|---|---|
