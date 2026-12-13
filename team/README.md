# O time do fsd

Identidades GitHub (GitHub Apps), código e operação dos agentes do fred-ships-donuts.

**Filosofia: agentes autônomos num time autônomo.** O time funciona sem o autor: cada papel decide, faz e entrega sozinho, e o que travaria esperando alguém se resolve dentro do time. O autor só entra no que é reservado a ele (as regras em `common/team.md`).

| agente | papel | bot | modelo | esforço | ferramentas cortadas além das comuns |
|---|---|---|---|---|---|
| kevin | PM | fsd-kevin[bot] | claude-opus-5-5 | medium | Agent |
| mel | Arquiteta | fsd-mel[bot] | claude-sonnet-5-5 | medium | nenhuma |
| stuart | Dev Node/TS | fsd-stuart[bot] | claude-opus-5-5 | medium | nenhuma |
| bob | QA | fsd-bob[bot] | claude-sonnet-5-5 | medium | Agent, WebSearch, WebFetch |

Cada papel é um usuário Linux no container, com uma conversa `claude --bg` própria. O supervisor `fsd-dispatch` (0 token) entrega cada tarefa e cada mensagem como um turno dessa conversa, mescla, limpa e vigia. O fluxo do card está em [CONTRIBUTING.md §2](../CONTRIBUTING.md#2-project-quadro); a migração do tmux, em [docs/process/native-migration](../docs/process/native-migration/SPEC.md).

## Comandos do autor

Rodam da sua máquina (pelo `docker exec` no container `fsd`, ou `FSD_CONTAINER`) ou no container como root. `bin/fsd-host.mjs` cuida disso; os argumentos vão como lista, nunca por shell.

| Comando | O que faz |
|---|---|
| `fsd-watch [--loop [s]] [--fix]` | estado, último sinal, contexto, tarefa e o que está errado em cada papel; o supervisor, o PAUSE e a fila de avisos. `--fix`: uma rodada do supervisor, se o laço não está no ar |
| `fsd-stats` | contexto de cada conversa, chamadas e tarefa atual. `consumo`: custo por papel e card. `painel`: retrabalho, desvios e tempo por coluna |
| `fsd-agent <papel> claude` | abre a conversa do papel neste terminal (← volta, Ctrl+Z sai; ela segue viva) |
| `fsd-agent <papel> claude "texto"` | manda o texto como autor; papel parado é religado |
| `fsd-agent <papel> [comando…]` | shell ou comando com a identidade do papel |
| `fsd-notify <papel[,papel…]> "texto"` | aviso do autor (`--quiet`: só no próximo turno) |
| `fsd-stop <papel…\|--all>` | pede o encerramento com handoff, espera `HANDOFF-OK` e para; `--force`, `--sem-handoff`, `--religar` |
| `fsd-progress`, `fsd-cleanup --dry`, `fsd-usage.mjs status`, `fsd-session status`, `fsd-dispatch status` | o que está parado, o que seria limpo, o uso da conta, as sessões e o estado do supervisor |

`bin/` inteira não entra no seu PATH, porque o `gh` dela passaria por cima do seu: ligue só os comandos acima em `~/.local/bin`.

## O que o supervisor faz a cada rodada

- **Tarefas:** correção primeiro, depois revisão, Ready for Development, arquitetura e triagem, sempre pela posição no quadro. Puxa o Backlog (`dispatch.readyMin` cards em cada fila Ready).
- **PR:** quem revisa depende do autor (Stuart ou gente: Mel e Bob; Mel: Bob e Kevin; Bob: Mel e Kevin; Kevin: Mel e Bob). PR sem card é trabalho pelo número. Conflito com a develop e CI vermelho voltam ao autor do PR. Com 2 aprovações no último commit, CI verde e sem conflito, mescla.
- **Mensagens:** quem trabalha recebe na próxima ferramenta; ocioso ou desligado, num turno. Avisos dos comandos são silenciosos (vão no próximo turno). O que ficou na caixa de quem parou volta para a fila.
- **Esperas** (`fsd-espera`, `fsd-wait`): leases com prazo. Com `--quando`, acorda quem espera quando a condição acontece ou não pode mais acontecer. Ciclo no mesmo ref, quieto há `deadlock.cycleMin`, vai ao juiz; todos esperando há `deadlock.stallMin`, ao Kevin.
- **Turno travado:** sem sinal (hook, ferramenta em andamento, statusline) além de `timing.turn`, a sessão é parada e a tarefa volta; a mesma tarefa travada `turn.maxRetries` vezes fica retida até o card mudar, e o autor é avisado.
- **Ocioso com tarefa aberta** (um erro da API acabou o turno): recebe a tarefa de novo depois de `turn.idleMin`.
- **Tentativas:** empurrão, lease vencido e turno travado somam num só contador por tarefa, que zera com a entrega ou com outra tarefa; a tentativa que chega a `turn.maxRetries` deixa o papel FLAT e avisa o Kevin, e daí em diante só o lease reenvia.
- **Conversa cheia:** acima de `dispatch.endOfDayAt`, pede o fechamento e abre outra; estourada, aposenta sem pedir nada.
- **Falha repetida:** 3ª seguida avisa o Kevin, 10ª avisa o autor, com espera crescente entre tentativas; o papel em espera não ocupa a vez dos outros.
- **Time ou card parado**, PAUSE velho, `blocked` resolvido e label `decision` nova: aviso a quem resolve.
- **Uso da conta:** vem da statusline das sessões. A partir de `usage.stopPct`, liga `PAUSE` e `PAUSE.usage` e comenta na issue de alerta; sai quando a janela reinicia. `PAUSE` feito à mão fica. `StopFailure` por limite pausa na hora.
- **Limpeza:** a cada `cleanup.loopSeconds`, tira worktree e branch mesclados há `cleanup.mergedMin`, como cada papel, e o branch remoto. Sujo ou com commit fora da develop fica.
- **Juiz, fim do dia e issue aguardando-autor** (`fsd-judge`, `fsd-eod`, `fsd-admit`).

Roda de uma cópia fixada (`fsd-dispatch pin`): um PR mesclado não muda o supervisor sem fixar a cópia nova. Diário em `dispatch/journal.jsonl`, log em `/var/log/fsd/dispatch.log`.

**Alerta ao autor (`fsd-alert`):** toast do Windows ou `notify-send`, a linha em `$FSD_STATE/ALERT` (sempre) e, sem desktop, um comentário na issue `agents.json → alert.issue`. Uma vez por caso.

## Ajuste desta instalação

`agents.local.json` no cofre (`~/.config/fsd-agents/`), fora do git, com os mesmos caminhos do `agents.json` e por cima dele, campo a campo. No container, o `fsd-users` o copia para `/etc/fsd/agents.local.json`, do root, no próximo `docker restart fsd`: um papel não muda o próprio limite. Inválido: vale o `agents.json`, com aviso.

    { "agents": { "mel": { "claude": { "model": "claude-sonnet-5-5", "effort": "medium" } } },
      "claude_common": { "context": { "restartAbove": 100000 } }, "timing": { "turn": { "silentMin": 45 } } }

O teto de contexto é um só: `min(limit − outputReserve, restartAbove)`. As faixas 🟡/🔴 avisam antes; acima de `restartAbove` o guard nega tudo, menos o fechamento (`WRAP_BASH` em `bin/fsd-context.mjs`): `fsd-handoff` (commit, push do branch sem PR, passagem, conversa nova), commit, conferências só de leitura, `fsd-pr open`, entrega e `memory_handoff_begin`; o push à mão continua negado. `fsd-restart` pede uma conversa nova.

## Mapa dos arquivos

```
<repo>/team/
├── bin/                        os comandos (cada um diz o uso no topo) e os módulos .mjs com testes ao lado
├── contracts/                  o JSON de cada entrega (schema e exemplos)
├── agents.json                 papéis, modelos, contexto, tempos, supervisor, alerta
├── claude-settings.json        hooks e deny de todos
├── redirects.json              fonte única de "ação negada → comando do time" (common/redirects.md é gerado)
├── mcp.json                    o único MCP: ai-memory
├── common/team.md              as regras do time, no prompt de todos
├── agents/<papel>/claude/      CLAUDE.md (o papel), settings.json e settings.session.json, skills/ (todas as do papel, sem link)
├── setup/                      container, simulação, falsos de teste (stub-claude, fake-gh)
└── docs/, evals/               fixtures, passo a passo do container, cenários de avaliação

No container
/etc/fsd/profiles/<papel>/      perfil do papel, do root (settings, prompt, skills, git)
/var/lib/fsd-state/<papel>/     estado do papel: outbox, inbox, session-state, live, leases, entregas
/var/lib/fsd-state/PAUSE        o PAUSE do time
/home/fsd-<papel>/repo, wt/     o clone e os worktrees do papel (0700)
/home/fsd-dispatch/.config/fsd-agents/dispatch/   o supervisor: tarefas, avisos, falhas, diário, cópias fixadas
/srv/fsd/team                   o código do time em uso, do root

No cofre (~/.config/fsd-agents, 600): keys/, ai-memory-tokens/, claude-oauth-token, agents.local.json
```

## Tempos do time

Todos em `agents.json` → `timing`, lidos pelo `bin/fsd-timing.mjs`. Campo faltando é erro. **Ping** é de quanto em quanto tempo algo confere; **prazo** é depois de quanto tempo algo age.

| campo | tipo | o que é |
|---|---|---|
| `waits.expireMin` | prazo (min) | validade de uma espera sem `--min` |
| `deadlock.cycleMin` · `stallMin` | prazo (min) | ciclo de esperas quieto vai ao juiz · todos esperando, ao Kevin |
| `judge.timeoutMin` | prazo (min) | a sessão do juiz que passa disso é morta e o caso vai para o autor |
| `readyGraceMin` | prazo (min) | `fsd-pr --ready` e `fsd-merge --ready` mostram o PR como parado |
| `turn.silentMin` · `toolGraceMin` · `toolDefaultMin` | prazo (min) | turno travado: sem ferramenta · folga do Bash · outra ferramenta |
| `turn.idleMin` | prazo (min) | ocioso com tarefa aberta a recebe de novo |
| `turn.watchSeconds` | ping (s) | `fsd-watch --loop` |
| `cleanup.loopSeconds` · `mergedMin` | ping (s), prazo (min) | limpeza · idade mínima do merge |
| `progress.stallMin` · `cardMin` · `repeatMin` | prazo (min) | time parado · card parado · o mesmo quadro volta a ser avisado |
| `progress.everyMin` · `pauseMin` · `inboxMin` | ping, prazo (min) | `fsd-progress` · PAUSE velho · aviso velho na caixa |
| `stop.pollSeconds` · `waitSeconds` | ping, prazo (s) | `fsd-stop` confere a resposta · desiste |

Fluxo novo (`maquinas.md` §8): obrigatórios já, cada Batch da sua regra os usa. Valor que não é número conta como faltando.

| campo | tipo | valor |
|---|---|---|
| `turn.maxRetries` | contagem | 3: tentativas da mesma tarefa (empurrão, lease, travado) até FLAT |
| `query.answerMin` · `judgeMin` · `adversaryMin` · `adversaryRetryMin` | prazo (min) | 5 · 3 · 10 · 2 |
| `gate.timeoutMin` · `maxRounds` | prazo (min), contagem | 3 · 2 |
| `step.maxMin` · `normalMin` · `mergeHintMin` · `splitHintMin` | min | 30 · 12 · 5 · 20 |
| `stepReview.maxMin` · `fix.maxMin` | teto (min) | 10 · 10 |
| `message.prepMin` | prazo (min) | 30 |
| `tray.maxItems` · `recommendedItems` | contagem | 7 · 4 |

`FSD_READY_GRACE` e `FSD_STOP_WAIT` passam por cima num comando só. Os do supervisor (`loopSeconds`, `taskLeaseMin`, `admitEveryMin`, `triggersEveryMin`) ficam em `agents.json` → `dispatch`.

## Colunas do quadro

O nome de cada coluna do Status leva o responsável entre parênteses (`Ready for Development (Stuart)`). `bin/fsd-stages.mjs` é o único lugar com os nomes: nome e responsável saem da mesma linha da tabela (a mesma que diz quem é avisado quando um card chega na fila). `stageName()` aceita a chave (`devReady`), o nome com ou sem o responsável, em qualquer caixa, e os nomes antigos; `fsd-board`, `fsd-queue`, `fsd-wait column` e os movimentos de `fsd-lib` comparam sempre por ele, então o código serve com o quadro do GitHub nos nomes velhos ou nos novos. `fsd-board rename [--dry]` põe os nomes de `fsd-stages.mjs` nas opções do GitHub, no lugar (mesmos ids, nenhum card muda de coluna; o estado de antes vai para `$FSD_STATE/board-rename-<data>.json` e o resultado é conferido). Rode uma vez depois do merge de uma mudança de nomes.

## Ação negada → comando do time

`redirects.json` é a fonte única. Quem lê: o hook `fsd-redirect-hook`, o `fsd-stop-guard` (`authorAsks`, `stopAsks`) e a tabela gerada em `common/redirects.md`.

- **Hook** (`PreToolUse`, Bash): casa o comando por token (separa `&&`, `||`, `;`, `|`, ignora `rtk`/`sudo`/`VAR=x`/`cd`/caminho do programa, não olha dentro de aspas nem de heredoc) e nega com `Blocked: <por quê>. Use: <comando>. Do not ask the author.` Só nega: erro de qualquer tipo sai 0 calado. O deny do perfil e o `fsd-native-guard` (que abre `bash -c`, `eval`, `env` e variáveis) seguem de guarda.
- **Stop `fsd-stop-guard`:** o papel que termina o turno pedindo algo ao autor é bloqueado uma vez com "não espere o autor"; o mesmo pedido de novo em 30 min passa, e o Kevin é avisado. O Kevin fica de fora (`authorAsksSkip`). `fsd-wait --waiting-for author` é recusado.
- `fsd-redirects --test` confere `docs/redirect-fixtures.tsv`; `--write` reescreve a tabela; `--check` sai 1 se ela estiver velha.
- `fsd-flow --write` regenera o fluxograma do CONTRIBUTING a partir de `fsd-stages.mjs`; o `npm test` confere.

## Juiz de impasse

`fsd-judge <n>` (só como o Kevin; o supervisor o chama) roda uma sessão headless isolada e só de leitura (`claude -p --model sonnet --effort medium`, prompt em `judge-prompt.md`; argv em `bin/fsd-judge.mjs`: só `gh pr view|diff` e `gh issue view` no Bash, nenhum `git` (o `--output` escreve arquivo), `--settings` negando o estado do time, credenciais e arquivos de segredo, e `--json-schema` com o contrato da resposta) sob a trava `$FSD_JUDGE_STATE/judge.lock` (padrão: `$FSD_STATE`; só a trava e o `judged/` mudam de lugar, as credenciais e as esperas seguem no `FSD_STATE`) e devolve um veredito em JSON (Facts, Rule, Verdict). Confiança alta e sem trava: comenta `Decision (judge, …)` no PR/issue e avisa as partes. Confiança baixa, decisão do autor, assunto reservado (#39, #40, `main`, label `decision`), 2º impasse no mesmo PR (`judged/<n>.json`), erro, timeout ou JSON inválido: não aplica nada e imprime o comentário `Deadlock: author decision needed`, que o Kevin posta. `FSD_DRY=1` não comenta, não avisa e não grava; com `FSD_JUDGE_FIXTURE=<arquivo>` lê a resposta do arquivo em vez de chamar o `claude`.

## Operação do container

O time roda no container, com um usuário Linux por papel (`fsd-kevin`, `fsd-mel`, `fsd-stuart`, `fsd-bob`), o supervisor `fsd-dispatch` (0 token) e o broker de tokens `fsd-broker`. Cada sessão é um `claude --bg` do papel, no sandbox do claude, num cwd do root (`/srv/fsd/cwd/<papel>`), com o clone do papel na home dele (`~/repo`) e o estado em `/var/lib/fsd-state/<papel>`.

1. **`team.env`** (modelo em `setup/team.env.example`): `FSD_NATIVE=1`. A versão do time não fica aqui: é o pin do `fsd-team` (passo 8).
2. **Cofre** (na home do `fsd`, no volume `fsd-home-team`): um token do ai-memory por papel em `~/.config/fsd-agents/ai-memory-tokens/<papel>`, as chaves dos Apps em `~/.config/fsd-agents/keys/*.pem` e o `~/.config/fsd-agents/claude-oauth-token` (login do Claude dos papéis).
3. **Criar o container** com as três `--security-opt` do sandbox (sem elas, a sessão falha fechado) e quatro volumes nomeados (sem eles, um `docker rm` perde os logins, os clones e o estado). As homes ficam todas no `fsd-home-team`; cada papel tem o próprio clone na home dele, que só ele lê:

   ```
   docker run -d --name fsd --hostname fsd-<nome> --restart unless-stopped --cap-add NET_ADMIN --device /dev/net/tun \
     --security-opt seccomp=unconfined --security-opt apparmor=unconfined --security-opt systempaths=unconfined \
     --env-file team.env -v fsd-home-team:/home -v fsd-projects:/media/fsd/Projects \
     -v fsd-srv:/srv/fsd -v fsd-state:/var/lib/fsd-state fsd
   ```

4. **Primeira vez:** `docker exec -it fsd entrar` e `fsd-setup` (clone do fsd e cofre). Depois rode `docker restart fsd`, porque o entrypoint só prepara o time nativo quando o container sobe. Sem pin, esse primeiro boot fixa a ponta da `develop` do GitHub.
5. **Login de cada papel:** sozinho. O `fsd-users` grava o `~/.claude/.credentials.json` de cada papel com o `claude-oauth-token` do cofre (o do `claude setup-token`); um token novo no cofre chega a todos no próximo `docker restart fsd`. A confiança da pasta da sessão também é gravada sozinha.
6. **Conferir:** `docker logs fsd` mostra o commit em uso (`fsd: time nativo em …`) ou o motivo da falha, e `docker exec fsd fsd-team status` mostra o pin e o que está rodando. Depois rode `docker exec fsd supervisorctl status fsd-broker fsd-dispatch`. Com `FSD_NATIVE=1` e o time não preparado, o `fsd-dispatch` fica em FATAL. O log das rodadas fica em `docker exec fsd tail -f /var/log/fsd/dispatch.log`.
7. **Pausar:** `docker exec fsd touch /var/lib/fsd-state/PAUSE` (nenhum turno novo; quem trabalha termina). Para voltar, `docker exec fsd rm /var/lib/fsd-state/PAUSE`. Um rate limit numa sessão também liga esse PAUSE, e ele cai quando a janela de uso reseta.
8. **Atualizar o time:** `docker exec fsd fsd-team pin` e depois `docker restart fsd`. O pin busca a `develop` do GitHub e fixa a ponta dela; se for o commit que já está fixado, nada muda. `fsd-team pin --host` fixa o HEAD do seu clone (`$FSD_REPO`), para rodar o que ainda não foi para a `develop` (só o que tem commit). Só o root muda o pin (validação R19): o time roda de uma cópia do root (`/srv/fsd/team.git`, com `transfer.fsckObjects`), e mexer no clone do host não troca o código dele. O pin fica em `/srv/fsd/team-pin.json` (`sha`, `source`, `at`), no volume `fsd-srv`; o que está rodando, em `/srv/fsd/TEAM_SHA`. Uma mudança no Dockerfile pede rebuild da imagem e recriar o container (`docker rm -f fsd` e o `docker run` acima); os dados ficam nos volumes.

## Segredos

- **Outra máquina:** os mesmos segredos vão cifrados em `secrets.tar.age`. Na matriz: `bin/fsd-secrets pack` e commit; na remota: `bin/fsd-secrets unpack`. Passo a passo do container em `team/docs/CONTAINER-PASSO-A-PASSO.md`; valores da sua instalação em `setup/team.env.example`.
- **Depois de mover ou renomear arquivos:** `setup/check-paths` (ou `npm run check:paths`) lista todo link, âncora, caminho de script e link simbólico quebrado, com `arquivo:linha`, e sai 1 se houver algum. Só lê; `--root <pasta>` confere outra árvore.
- **Antes do commit:** `setup/format` (ou `npm run format`) formata com o prettier todo o JS/TS versionado, inclusive os executáveis de node sem extensão (escolhidos pelo shebang), com chaves em todo `if`, `for` e `while`; `--check` só confere, e é o que o CI roda.
- **Documentação do código:** `setup/check-docs` (ou `npm run check:docs`) confere o JSDoc do que a branch mexeu (o exportado com uma linha tocada) e os tipos do JSDoc nessas linhas; a regra está no [CONTRIBUTING](../CONTRIBUTING.md#documentação-do-código). Com arquivos na linha de comando, confere só esses.
- **Antes de mexer em caminhos, setup ou scripts:** `setup/simulate-envs` clona o branch atual em vários layouts (containers com nomes e caminhos diferentes, a matriz, caminho com espaços) e mostra onde quebra; termina com saída 0 só sem falhas.
- **`keys/<slug>.pem`:** perdeu ou vazou? Gere outra na página do App e apague a antiga.
- **`claude-oauth-token`:** troca com `claude setup-token`. Salve sem ecoar na tela: `read -rsp "token: " T && umask 077 && printf '%s\n' "$T" > claude-oauth-token && unset T`.
- **`ai-memory-tokens/<nome>`:** troca com `ai-memory api-key rotate <ID> --json`, gravando o `aim_…` novo no arquivo. Para ver os IDs, use `ai-memory api-key list`.
- **`cache/`:** são tokens descartáveis.

## ai-memory

- Cada agente é um usuário próprio no servidor (`kevin`, `mel`, `stuart`, `bob`), com login web desligado.
- O handoff que um agente cria volta só para ele.
- Páginas e sessões do projeto `<workspace>/<projeto>` do ai-memory são compartilhadas com você.
- Para um agente novo:
  1. `ai-memory user add-human --username <nome> --role user`;
  2. `ai-memory user disable --yes <nome>`;
  3. `ai-memory api-key add --username <nome> --label fsd-<nome> --json`, com o `aim_…` gravado direto em `ai-memory-tokens/<nome>`.

## Regras no GitHub

- Ruleset `ProtMain` (main): só o Admin (você, bypass always) atualiza/faz merge;
  PR exige 1 aprovação; merge comum (sem squash). Agentes abrem e aprovam PRs de outros agentes.
- Interaction limits: collaborators_only, expira 2027-05-08 — renovar.
