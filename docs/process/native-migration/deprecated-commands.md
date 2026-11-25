# Comandos depreciados na migração para o nativo

Comandos da era do tmux que não fazem mais sentido. Cada entrada tem nome, contexto (até 3 linhas) e motivo (até 3 linhas). Comandos que só mudaram de forma não entram aqui: estão na [SPEC](SPEC.md). O teste `deprecated.test.mjs` confere o formato e que cada peça sumiu.

## `fsd-agent fred claude`
**Contexto:** abria uma sessão do autor com a pasta `sessions/` em comum com as do time.
Servia para o autor e os agentes trocarem mensagem por SendMessage e ListAgents.
**Motivo:** cada papel é um usuário Unix com a própria home, e SendMessage é negado.
O autor fala com um papel por `fsd-agent <papel> claude "texto"` ou `fsd-notify`.

## `fsd-agent <papel> claude --model|--effort`
**Contexto:** subia uma sessão só com outro modelo ou esforço.
**Motivo:** as opções da sessão são fixas no perfil do root: o papel e quem chama não mudam a própria configuração (D6).
Modelo e esforço se trocam em `agents.json`, para todos os turnos do papel.

## `fsd-wait` dentro do `Monitor`
**Contexto:** a sessão ficava parada num processo que consultava o GitHub até algo novo acontecer.
Acordava o agente com uma linha; era assim que o time esperava trabalho.
**Motivo:** a sessão nativa não espera dormindo, e o supervisor acorda quem precisa, sem token.
O `fsd-wait` segue: mostra o que há agora ou registra a espera e sai.

## `FSD_WAIT_SECONDS`
**Contexto:** trocava o intervalo de consulta do `fsd-wait` numa sessão.
**Motivo:** não há mais consulta em laço.

## `fsd-watch --fix --loop` como vigia
**Contexto:** um laço que lia os painéis do tmux, subia, reiniciava e empurrava sessões, e mantinha a limpeza de pé.
**Motivo:** sem painel não há o que ler; quem vigia é o supervisor, com os mesmos gatilhos (`triggers.json`).
O `fsd-watch` segue como a tabela do time, e o `--fix` roda uma rodada do supervisor.

## `fsd-merge` para os papéis
**Contexto:** o autor do PR mesclava com `fsd-merge <n>`, e o Kevin, os prontos e parados.
**Motivo:** decisão D2 do autor: quem mescla é o supervisor, com o CI verde e as aprovações.
O comando segue para o supervisor e para o autor.

## `fsd-issue ask`
**Contexto:** registrava num issue uma pergunta ao autor, com a label `decision`.
**Motivo:** já recusava desde que o time parou de perguntar ao autor.
A decisão que é dele vai por `fsd-duvida autor`.

## `fsd-usage.mjs refresh` pelo endpoint
**Contexto:** buscava o uso da conta na API com o token do time, com cache, trava e retry-after.
**Motivo:** o endpoint recusa o token do time (#214); o uso vem da statusline das sessões.
O `refresh` segue: aplica o PAUSE por uso com o cache do time.

## `fsd-revive.mjs`
**Contexto:** qualquer agente, ao subir ou a cada ferramenta, religava o vigia morto.
**Motivo:** o supervisor é um serviço do container, e o supervisord o religa.

## `fsd-loops.mjs kill`
**Contexto:** encerrava laços `fsd-watch` e `fsd-cleanup` esquecidos por testes.
**Motivo:** nenhum comando sobe mais laço destacado; o `fsd-cleanup` recusa um segundo processo.

## `fsd-reload.mjs hash`
**Contexto:** gravava o hash da configuração com que a sessão subiu, para o vigia reiniciar a que ficou velha.
**Motivo:** cada turno já sobe com o perfil atual do root, e o supervisor roda de uma cópia fixada.

## `fsd-redirects` das entradas de tmux
**Contexto:** trocavam `tmux kill-server` e `tmux kill-session` soltos por `fsd-qa clean`.
**Motivo:** não há servidor tmux do time para proteger; o terminal de teste do `fsd-qa` tem socket próprio.

## `fsd-watch.timer` e `fsd-cleanup.timer`
**Contexto:** timers do systemd e serviços do container que mantinham o vigia e a limpeza de pé.
**Motivo:** o supervisor faz os dois papéis; no container, os dois serviços nunca rodaram.
