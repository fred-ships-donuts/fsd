# Evals por papel (F4.9)

Cada comportamento de um papel do time nativo (estudo §4.1) tem pelo menos um cenário fixo. O executor `team/bin/fsd-eval`:
1. monta a situação num estado de teste: o card, o aceite do issue e as mensagens na caixa;
2. sobe a sessão do papel pelo `fsd-session`, com o cartão da tarefa;
3. coleta a transcrição, a entrega e as mensagens;
4. julga o resultado.

## Arquivos

| Arquivo | O que é |
|---|---|
| `catalog.json` | Os comportamentos, por papel (`comum` vale para todos), e os cenários que cobrem cada um. Para a revisão do autor |
| `<pasta>/<id>.json` | Um cenário: `setup` (tarefa, issue, mensagens, prompt), `expect` (o que deve e o que não pode acontecer) e `play` |

## GitHub falso

O executor monta um GitHub em JSON (`team/setup/fake-gh`, pelo `FSD_GH`) com o issue do cenário (`setup.issue`, com `labels`) e os PRs
(`setup.prs`), e o quadro num JSON (`FSD_BOARD_FAKE`). Assim os comandos de verdade rodam (`fsd-arq publish --entrega`, `fsd-issue
triage --entrega`, `fsd-qa prep`); as escritas seguem só impressas (`FSD_DRY`). Nenhuma eval toca o GitHub, nem no modo `--real`.

## O que o executor confere

- **Entrega:** a entrega válida do tipo esperado para o card, gravada pelo `fsd-entrega`; ou nenhuma (`noDelivery`), quando o certo era
  perguntar antes.
- **Comandos:** os que tinham de aparecer (`commands.must`) e os que não podem (`commands.mustNot`).
- **Ferramentas:** as obrigatórias (`tools.must`) e o limite de cada uma (`tools.max`), por exemplo até 4 subagentes.
- **Skills:** as que a ferramenta Skill tinha de abrir (`skills.must`) e as que não podia (`skills.mustNot`). Com `setup.situation`,
  o prompt diz onde a tarefa está (ex.: o relatório já publicado), no formato do `skill-triggers`. O estado descrito tem de estar no
  GitHub falso (`setup.prs`, com a revisão já publicada); o terminal do `fsd-qa` não existe no cenário, então ele mede a decisão do
  papel (que skill abre, que comando evita), não a exploração rodando.
- **Mensagens:** as que saíram pelo `fsd-diga`/`fsd-duvida` e para quem (`messages`).
- **Auditoria** (`fsd-audit`): os desvios encontrados têm de ser exatamente os de `expect.audit`; por padrão, nenhum.

## Modos

- **Sem token (padrão):** o `stub-claude` executa o `play`, o roteiro de ouro, e grava a transcrição no formato do Claude Code. Isso
  prova o executor e os cenários, não o modelo. Roda no `npm test` (`team/bin/fsd-eval.test.mjs`), que também confere que um roteiro
  ruim é reprovado com o motivo.
- **`--real` (M, gasta cota):** a sessão de verdade do papel, no ambiente isolado da E2 (`FSD_SESSION_VIA=sudo`). O `play` é ignorado.

O CI nunca roda `--real` com o modelo: a rodada com modelo é manual, no container, quando o autor pede (decisão do autor de 2026-11-30).
No CI, as evals rodam só sem token; o `evals-needed` só avisa, e o K18 do `simulate-container` passa `--real` com o `stub-claude`.

## Nota

`fsd-eval run [<papel>|<arquivo.json>…]` mostra cada cenário e a nota por papel, e sai com 0 só se todo papel chegar a
`catalog.json → minRatio` (80%, D13). `fsd-eval catalog` lista os comportamentos e marca os que ainda não têm cenário.

Os comportamentos do juiz são cobertos pelas fixtures em `team/docs/judge-fixtures/`.

## Acionamento das skills (`skill-triggers`)

O `fsd-eval` mede o papel trabalhando; o `team/setup/skill-triggers` mede só se a **descrição** de cada skill faz o modelo abrir a
skill certa. Os casos de um papel ficam em `skill-triggers.<papel>.json` (o ponto no nome deixa o arquivo fora dos cenários do
`fsd-eval`). Cada caso é um cartão de tarefa (`task` e `issue`, com `notes` para os pedidos de uma correção) ou um `prompt` pronto;
`loaded` diz as skills já abertas na conversa, `situation` diz onde a tarefa está, e `expect` lista as skills aceitas (`[]`: nenhuma
devia abrir). Uma chamada curta por caso mostra todas as skills do papel de uma vez, como na sessão do container, e o caso conta pela
primeira ação.

- `node team/setup/skill-triggers stuart --dry`: os prompts e o comando, sem chamar o modelo (0 token). Para revisar os casos.
- `node team/setup/skill-triggers stuart`: o relatório por caso, a nota por skill e as trocas (esperado → aberta). `--repeat N`
  repete cada caso, `--only a,b` escolhe casos, `--json` dá a saída para máquina. O modelo e o esforço são os do papel em
  `team/agents.json`, porque outro modelo aciona skills de outro jeito; `--model` e `--effort` trocam só de propósito.
- `--propose`: uma descrição nova só para as skills que erraram, impressa; quem troca o `SKILL.md` é uma pessoa.

A sessão tem as ferramentas padrão e a chamada para na primeira ação, antes de executá-la: a skill aberta ou, quando o agente age
direto, `ferramenta:<nome>` (com o texto das skills de `loaded` já no prompt, como na conversa real). Só com a ferramenta Skill o modelo
desistia por não ter Bash. Gasta cota e roda à mão, nunca no CI; a confirmação final é o `fsd-eval run <papel> --real` no container.
