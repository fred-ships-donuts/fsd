# Decisões autônomas: expediter

Donut feito de ponta a ponta pelo próprio fluxo do produto (Craving → Flavor → Rise → Prep → Fry → Taste → Takeout), sem interação com o autor depois de "build, pode seguir". Cada decisão abaixo foi tomada pelo agente; nenhuma foi confirmada pelo autor.

Branch: `feat/expediter` (7 commits, sem push e sem PR). Documentos: `bakery/kitchen/expediter/` (craving, flavor, rise), `bakery/rack/expediter/` (prep, tasks, proofs, taste) e `bakery/kitchen/decisions.md` (AD-001 a AD-003).

## Processo

1. **Aprovações gravadas com as suas palavras de delegação.** Craving, Flavor e Prep pedem aprovação do usuário. Usei trechos da sua mensagem ("build, pode seguir"; "pode seguir e tomar decisoes por si so") como `--user`. No Flavor, todas as perguntas em aberto viraram linhas `y - Q1 delegated` em `## Assumptions`, citando "trabalhe autonomamente atribuindo as recomendacoes ao inves de realizar interacao comigo".
2. **As primeiras aprovações foram escritas à mão e depois regravadas com `fsd approve`.** O comando ainda não existia quando o Flavor e o Prep foram aprovados. Depois da Fry 2, regravei Craving, Flavor e Prep pelo próprio CLI, para ter o sha.
3. **O Flavor mudou duas vezes depois de aprovado e foi reaprovado nas duas.** A primeira vez foi para resolver os 8 achados da leitura a frio do Rise. A segunda foi para a regra da Fry (uma task por item do Prep). Na segunda, o próprio mecanismo pegou a edição: `fsd check flavor --approved` e `fsd check prep` recusaram com `changed after approval` até a nova aprovação.
4. **Rodei o `fsd donut takeout` sem pedir confirmação.** A skill pede confirmação antes do takeout, mas você deu autonomia. O comando só move a pasta de `bench` para `rack`. Não rodei `fsd donut archive`.
5. **Rodei `fsd donut new expediter` eu mesmo** para criar o Prep, com o slug da Kitchen. A skill `fsd-bakery-donuts` diz que quem cria o donut é o usuário.
6. **`bakery/` ficou fora dos commits.** Já estava sem rastreamento no git antes (junto com o `donut-discard` de outra sessão), e o `fsd check takeout` ignora essa pasta. Se quiser os documentos no git, faça um commit à parte.
7. **Não rodei os evals das skills.** Mudei `fsd-craving`, `fsd-flavor`, `fsd-prep` e `fsd-rise` e criei `fsd-expediter` (com `evals/evals.json`). O AGENTS.md pede permissão expressa antes de rodar evals, porque eles gastam tokens. Sugestão: rode os evals dessas cinco skills.

## Produto

8. **Formato da aprovação:** sufixo ` - sha: <12 hex>` nas linhas `**Approved**` e `**Verdict**`, opcional nos padrões que já existiam (AD-001).
9. **O que o sha cobre:** os 12 primeiros dígitos do sha256 do arquivo com finais de linha LF, sem o frontmatter YAML e sem as linhas de aprovação fora de blocos cercados. O frontmatter fica de fora porque o `status` do `prep.md` muda no takeout (AD-002).
10. **Quem grava o sha é o CLI** (`fsd approve`, AD-003), não a skill: um modelo de linguagem não calcula sha256 com confiança.
11. **Formato do comando:** `fsd approve <stage> [donut] --user "<palavras>"`, com as palavras do usuário numa opção obrigatória. Se fosse argumento posicional, ficaria ambíguo junto com o `[donut]` opcional. O Craving também exige `--verdict` e `--why`. Fora do Craving, essas duas flags são recusadas com `--verdict and --why go with craving only`, mensagem que não está no Flavor.
12. **`--approved` inclui a estrutura.** Não há modos separados `--structure`/`--approval`: aprovar um documento com estrutura quebrada não faz sentido, e o Rise não tem aprovação.
13. **Aprovações antigas, sem sha:** continuam valendo em `fsd check rise` e `fsd check prep`, para não quebrar os Flavors aprovados em `docs/spec/`. São recusadas por `--approved` e por `fsd check takeout`.
14. **O `fsd check prep` comum julga só a aprovação do Flavor.** O sha do próprio Prep fica com `--approved` e com o takeout. Sem isso, reaprovar um Prep editado entraria em loop (achado da leitura a frio).
15. **Onde a linha é gravada:** depois das linhas `- ` do cabeçalho ou, sem elas (Prep criado pelo `fsd donut new`), logo abaixo do título `# `.
16. **Palavras recusadas:** em `--user`, aspas de qualquer tipo (`"`, `“`, `”`), quebra de linha e menos de 3 caracteres. Em `--why`, quebra de linha e texto vazio. Antes de gravar, o comando valida a linha que montou.
17. **Veredito recusado (`not now`, `do not build`):** o `fsd approve craving` aceita `## Success: None - declined`, porque a checagem recebe o veredito que está sendo gravado. Sem isso, um Craving recusado nunca seria aprovado.
18. **Donut em andamento:** tem pasta em `kitchen/` ou `bench/`, não tem pasta em `rack/` nem `fridge/`, e o Craving não tem veredito recusado. O `[donut]` opcional vale para `fsd approve` e para `fsd check craving|flavor|rise|prep|taste|takeout`, mas não para `fsd fry` nem `fsd donut`. Hoje, sem nome, os comandos param, porque `donut-discard` também está em andamento.
19. **As mensagens dos gates agora indicam `fsd approve`** e dizem em que arquivo está o problema (`flavor.md:`, e não mais `prep.md:`). Os templates e os exemplos que o produto distribui foram regravados com o sha.
20. **Tabela do `fsd-expediter`:**
    - A Fry termina com uma task por item `### <n>` do Prep, todas `done` ou `skipped`.
    - O Taste termina com o `taste.md` existindo e o `fsd check takeout` passando.
    - A skill nunca sonda com `fsd check taste`, porque esse comando escreve o `proofs.md`.
    - Um donut em `rack/` ou `fridge/` encerra o fluxo antes da linha 1 (achado do Verifier).
21. **Glossário:** `Expo` virou `Expediter (Expo)`, com os dois sentidos, team e produto.

## Fora do escopo (decidido)

- Dependência entre etapas: o Prep gravar o sha do Flavor em que se baseou.
- Sha na leitura a frio do Rise.
- O fluxo team do repositório.

## Riscos que ficaram (notas do Verifier, sem bug confirmado)

- O sha não cobre a linha do veredito. Trocar `build` por `not now` à mão mantém o `--approved` passando.
- Uma segunda linha de aprovação escrita à mão, depois da primeira, não muda o sha.
- Um arquivo que começa com BOM não foi testado.
- `fsd approve rise` sem nenhum donut em andamento reclama do donut antes de reclamar da etapa desconhecida.
