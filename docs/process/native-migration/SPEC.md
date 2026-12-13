# SPEC: migração completa do time para o nativo

Cobre os requisitos R1 a R15 do [PRD](PRD.md). O supervisor é o `fsd-dispatch`; tudo nele é sem token.

## 1. Peças novas

### 1.1 Avisos (`fsd-notices.mjs`) — R4
- Um arquivo por aviso em `$FSD_STATE/dispatch/notices/<id>.json`: `{ from, to, text, urgent, ref?, key? }`. `from` é `supervisor` ou `autor`.
- `add()` com a mesma `key` de um aviso ainda não entregue não duplica; troca o texto.
- `list()` devolve no formato das mensagens do outbox (com `file`), então `decide()`, `deliver` e `consume` valem sem mudança: o aviso religa, entra no turno ou vai à caixa de quem trabalha.
- Arquivo ilegível, destino desconhecido ou texto vazio: recusado, com linha no log, e tirado da fila.
- Todo `tellKevin` passa a usar `add()`.

### 1.2 Vigia de turnos (`fsd-vigil.mjs`) — R2
Pura. Entra: sessões, estado do hook, ferramentas em andamento, relógio e `timing.turn`.

| Situação | Vivo enquanto |
|---|---|
| Bash em andamento | `now < início + timeout do comando + toolGraceMin` |
| outra ferramenta em andamento | sinal há até `toolDefaultMin` |
| nenhuma ferramenta | sinal há até `silentMin` |

- Sinal = o mais novo entre a hora do hook, o registro das ferramentas e o arquivo da statusline (`cost.json`).
- As ferramentas vêm de `<estado do papel>/live/<id>.json`, gravadas pelo `fsd-context-guard` (antes em `/tmp`, que o supervisor não lê).
- Travado → ação `unstick`: para a sessão, limpa `live/`, devolve a tarefa, avisa o Kevin. A mesma tarefa travada `turn.maxRetries` vezes (o contador soma empurrão e lease) → alerta ao autor e a tarefa fica retida até o card mudar.
- Hora do hook ilegível ou ausente: conta a partir da primeira rodada em que foi vista; nunca trava por falta de dado.
- Vale sob PAUSE (parar o que morreu não é trabalho novo).

### 1.3 Falha repetida (`fsd-failures.mjs`) — R2, R5
- Assinatura da ação = tipo + destino + tarefa/PR. Na 3ª falha seguida: aviso ao Kevin. Na 10ª: alerta ao autor, uma vez. Sucesso zera.
- Espera entre tentativas: nenhuma depois da 1ª falha (a rodada seguinte tenta), depois 1, 2, 4, 8, 16 e 30 min. Um papel em espera não conta como ocupado e não recebe turno (`decide({ cooling })`); os outros seguem.
- Rodada inteira que falha (quadro ou GitHub fora): 10 seguidas → alerta ao autor; a próxima boa zera.

### 1.4 Card parado — R2
- **Time parado:** há card aberto sem bloqueio, ninguém trabalha, nenhuma ação de tarefa saiu e isso dura `progress.stallMin` → um aviso ao Kevin com o card mais antigo. Não vale sob PAUSE nem sem cota.
- **Card parado:** coluna de trabalho sem movimento há `progress.cardMin` → um aviso por movimento.
- **PAUSE velho e caixa velha:** regras atuais do `fsd-progress`.

### 1.5 Uso da conta — R3
- A cada rodada o supervisor aplica `fsd-usage` com o cache do time. `resets_at` aceita segundos (statusline), milissegundos e ISO.
- **Não sai sozinha** (decisão do autor, 2026-12-10): nem a hora de volta, nem uma leitura nova abaixo do limite, nem o tempo retomam o time. Só o autor retoma, com `fsd-resume`; com o uso ainda acima do limite, ele recusa sem `--force`, e com `--force` libera aquela janela até ela virar. A pausa reativa (`StopFailure` `rate_limit`) segue a mesma regra.
- Ligar a pausa alerta o autor uma vez por janela; a retomada pelo autor limpa o alerta.

### 1.6 Gatilhos do supervisor — R6
| Gatilho | O que acontece |
|---|---|
| `blocked` com todos os `Blocked by` fechados | aviso ao Kevin, uma vez por conjunto |
| label `decision` nova (menos #39 e #40) | aviso ao Kevin, uma vez por issue |
| PR em conflito com card em In Review ou Ready to Merge | card → Changes Requested; tarefa do autor do PR |
| PR aberto sem card | revisores trabalham pelo PR; com o portão aberto, o supervisor mescla |
| PR da Mel, do Bob ou do Kevin | revisam os outros dois, nunca o autor; a correção volta ao autor do PR |

Revisores: Stuart e autor humano → Mel e Bob; Mel → Bob e Kevin; Bob → Mel e Kevin; Kevin → Mel e Bob. Sem card não há aceite numerado: a tarefa é `revisao` para todos. PR humano com mudança pedida não vira tarefa de ninguém.

### 1.7 Esperas com condição — R7
O lease ganha `cond: { pr, on, head? }`. O supervisor confere a cada rodada: condição cumprida → solta o lease e avisa quem esperava; PR fechado sem a condição → solta e avisa o motivo.

### 1.8 Parada de papel (`stopped.json`) — R9
`decide()` ignora papel parado: sem turno, sem tarefa; mensagens ficam guardadas. Um card cujo papel está parado não conta como time parado.

### 1.9 Da máquina do autor (`fsd-host.mjs`) — R9
Comando de autor fora do container (sem `/var/lib/fsd-state`) se reexecuta por `docker exec` no container `FSD_CONTAINER` (padrão `fsd`), como o usuário que a tabela diz. Argumentos vão como lista, nunca por shell. Container parado: uma linha e saída 4.

### 1.10 Limpeza por papel — R10
Verbo novo `cleanup <branch>` no `fsd-session-exec`: como o papel, tira worktree e branch local daquele nome só se estiver limpo e sem commit fora da `develop`. O branch remoto sai pelo token do supervisor.

## 2. Inventário e destino de cada comando — R1

Estados: **F** funciona como era · **M** mudou de forma, mesmo propósito · **D** depreciado.

| Comando | Destino | No nativo |
|---|---|---|
| `fsd-watch` | M | tabela do time pelo supervisor; `--fix` roda uma rodada; `--loop [s]` repete a tabela; o vigia é o próprio supervisor |
| `fsd-wait any`, `todo`, `mine`, `ready`, `column`, `backlog`, `decision`, `blocked`, `deadlock` | M | mostra o que há agora e sai; quem acorda é o supervisor |
| `fsd-wait pr <n> <cond>` | M | já cumprida: diz e sai 0; senão registra a espera com condição (1.7) e sai 0 |
| `fsd-wait … --waiting-for` | M | registra o lease com ou sem condição |
| `fsd-notify` | M | outbox (papel), avisos (autor); `sent: a,b`; `--quiet` vai no próximo turno |
| `fsd-inbox drain, count, valid, append` | M | `append` para colega vai pelo outbox; o resto igual |
| `fsd-restart [--dry-run]` | M | abaixo do `restartAbove`: segue; acima: pede conversa nova ao supervisor, que aposenta sem nada só no disco |
| `fsd-handoff [--state] [--commit] [--push] [--comment -] [--note] [--restart]` | M | fecha a conversa acima do `restartAbove`: cada parte sozinha com o seu parâmetro; sem parâmetro, roda as que cabem e diz as puladas e por quê |
| `fsd-stop <papéis>`, `--all`, `--sem-handoff`, `--force` | M | pede o fechamento, espera, para e marca parado; `--religar` desfaz |
| `fsd-agent <papel>`, `<papel> <comando>` | M | shell ou comando como o usuário do papel, no container |
| `fsd-agent <papel> claude ["texto"]` | M | abre a conversa (`claude attach`); com texto, manda como autor; papel parado é religado |
| `fsd-agent fred`, `--model`, `--effort` | D | ver `deprecated-commands.md` |
| `fsd-alert` | F | o supervisor chama; no container, arquivo e #147 |
| `fsd-progress` | M | regras rodam no supervisor; o comando mostra agora |
| `fsd-cleanup --once, --loop, --dry` | M | supervisor chama; por papel (1.10) |
| `fsd-stats` | M | estado, contexto, tarefa e custo lidos do supervisor |
| `fsd-stats consumo, painel` | F | também da máquina do autor |
| `fsd-queue` | M | textos do nativo; igual no resto |
| `fsd-dev start, sync` | M | Kevin e Mel: só `start - <slug> --docs` ou `--chore`, sem card |
| `fsd-review start, diff, read, post` | M | Kevin: só PR de revisor; Bob: só PR sem issue |
| `fsd-issue show, new, decide, triage` | M | `new` liberado à Mel |
| `fsd-pr` e subcomandos | M | textos e avisos do nativo |
| `fsd-arq`, `fsd-board` | M | avisos chegam |
| `fsd-qa` e subcomandos | M | `fsd-qa wait` para comando demorado (#310) |
| `fsd-merge <n>`, `--ready` | M | supervisor e autor; para papel segue negado (D2), ver `deprecated-commands.md` |
| `fsd-judge` | F | |
| `fsd-usage refresh, status, resume, statusline, stop-failure` | M | `refresh` aplica o cache do time; `resume` é o `fsd-resume` |
| `fsd-resume [--force]` | M | só o autor: apaga o PAUSE (por uso ou à mão); com o uso ainda acima do limite, recusa sem `--force`. A pausa por uso não sai sozinha (decisão do autor, 2026-12-10) |
| `fsd-context-guard`, `fsd-stop-guard`, `fsd-redirect-hook`, `fsd-redirects` | M | textos e avisos do nativo |
| `fsd-flow` | M | diagrama do nativo |
| `fsd-token`, `fsd-token-file`, `gh`, `git-credential-fsd`, `fsd-denied-hook`, `fsd-map`, `fsd-mcp-filter`, `fsd-trash`, `fsd-verify-hook` | F | |
| `fsd-aceitar`, `fsd-secrets`, `fsd-sync-pair`, `fsd-memory-backup` | F | da máquina |
| `fsd-release` | F | intocado (adiado) |
| `fsd-session`, `fsd-session-hook`, `fsd-dispatch`, `fsd-diga`, `fsd-duvida`, `fsd-espera`, `fsd-entrega`, `fsd-ticket`, `fsd-admit`, `fsd-broker`, `fsd-native-guard`, `fsd-audit`, `fsd-eval` | F | já nativos |
| módulos `fsd-pane`, `fsd-dialogs`, `fsd-revive`, `fsd-reload`, `fsd-fresh` | D | sem painel nem vigia à parte |
| serviços `fsd-watch` e `fsd-cleanup` do container e timers do systemd | D | o supervisor faz |

## 3. Segurança, sem mudança
- Um papel não grava na pasta de outro, não vê token de outro e não escreve em `develop` nem `main`.
- Aviso do autor só entra por quem já controla o container (`docker exec` como `fsd-dispatch`).
- O `fsd-stop --force` e a limpeza nunca descartam mudança não enviada sem dizer.
