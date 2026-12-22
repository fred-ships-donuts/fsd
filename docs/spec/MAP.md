# SPEC migration map

Where each heading of the old `SPEC.md` goes (#41). Old numbering stays in the first column: code and docs cite "SPEC 5.5", "4.5", "6.9", and this map is how those references resolve. Do not rewrite those citations.

State: `moved` (in this repository now), `decision` (becomes an author decision), `removed` (superseded, no longer kept). Every old heading is `moved`, except 6.10, `removed` because 6.12 superseded it; `SPEC.md` was removed in #56. A row with no number in the old SPEC is `decision`.

Notes:
- Moved text was translated to English (#405) and sits under the template's English headings. The `## N.` heading lines of §1–§5 are replaced by the destination heading; the `### N.M` headings are kept inside `## Behavior`.
- The 39 items of §12 are in the `## Acceptance` of the Flavor that owns each one (`### A<n> 12.N …`, the old number kept in the text); item 12.27 (tests run for any user) is in `docs/ARCHITECTURE.md#tests`. A Flavor with no §12 item has `Acceptance` = `None`.
- §13 "Decididos" is `docs/DECISIONS.md`; its "Pendente" items are links to their issues there, not copied.
- "Fora de escopo (v1)" is the Craving's `## Out of scope`; §1 is its `## Expected result`; §2 is the Rise's `## Feasible`.
- No destination exceeded its limit, so no slug was split (§6–§8 included). The `## 6.`, `## 7.` and `## 8.` headings map to the `#behavior` of the first file of each group.
- A `# Login OAuth` line inside a fenced example in §4.5 is not a heading and is not listed.

| Old heading | Destination | State |
|---|---|---|
| 1. Objetivo | `docs/spec/product/craving.md#expected-result` | moved |
| Fora de escopo (v1) | `docs/spec/product/craving.md#out-of-scope` | moved |
| 2. Stack | `docs/spec/stack/rise.md#feasible` | moved |
| 3. Catálogo de skills | `docs/spec/catalog/flavor.md#behavior` | moved |
| 4. Destinos, registro e estado | `docs/spec/state/flavor.md#behavior` | moved |
| 4.1 Destinos das skills | `docs/spec/state/flavor.md#41-skill-destinations` | moved |
| 4.2 Estrutura de diretórios da CLI | `docs/spec/state/flavor.md#42-cli-directory-structure` | moved |
| 4.3 Registro `installed.json` | `docs/spec/state/flavor.md#43-installedjson-registry` | moved |
| 4.4 Estado de uma skill | `docs/spec/state/flavor.md#44-skill-state` | moved |
| 4.5 Donuts no `bakery/` | `docs/spec/donut-files/flavor.md#45-donuts-in-bakery` | moved |
| 5. Comandos | `docs/spec/commands/flavor.md#behavior` | moved |
| 5.1 `fsd init` | `docs/spec/init/flavor.md#51-fsd-init` | moved |
| 5.2 `fsd update` | `docs/spec/update/flavor.md#52-fsd-update` | moved |
| 5.3 `fsd update skill [nome]` | `docs/spec/update/flavor.md#53-fsd-update-skill-nome` | moved |
| 5.4 `fsd link skill [nome]` | `docs/spec/link/flavor.md#54-fsd-link-skill-nome` | moved |
| 5.5 `fsd donut` | `docs/spec/donut/flavor.md#55-fsd-donut` | moved |
| 6. Assistente interativo | `docs/spec/wizard/flavor.md#behavior` | moved |
| 6.1 Estrutura de toda tela | `docs/spec/wizard/flavor.md#61-structure-of-every-screen` | moved |
| 6.2 Fluxos e passos | `docs/spec/wizard/flavor.md#62-flows-and-steps` | moved |
| 6.3 Resultado | `docs/spec/wizard/flavor.md#63-result` | moved |
| 6.4 Barra de progresso do rodapé | `docs/spec/wizard-screen/flavor.md#64-footer-progress-bar` | moved |
| 6.5 Temas | `docs/spec/wizard-screen/flavor.md#65-themes` | moved |
| 6.6 Entrada sem terminal | `docs/spec/wizard/flavor.md#66-input-without-a-terminal` | moved |
| 6.7 Pendências do layout | `docs/spec/wizard-screen/flavor.md#67-open-layout-items` | moved |
| 6.8 Fluxo Apagar | `docs/spec/uninstall/flavor.md#68-uninstall-flow` | moved |
| 6.9 Execução depois da confirmação (fases) | `docs/spec/run/flavor.md#69-run-after-confirmation-phases` | moved |
| 6.10 A rosquinha e o nome no cabeçalho | none: superseded by 6.12 (`docs/spec/wizard-screen/flavor.md`) | removed |
| 6.11 Redesenho e janelas pequenas | `docs/spec/wizard-screen/flavor.md#611-redraw-and-small-windows` | moved |
| 6.12 O cabeçalho definitivo (2026-11-07) | `docs/spec/wizard-screen/flavor.md#612-the-final-header-2026-11-07` | moved |
| 7. Atualização da CLI | `docs/spec/self-update/flavor.md#behavior` | moved |
| 8. Erros, saída e configuração | `docs/spec/errors/flavor.md#behavior` | moved |
| 8.1 Erros e códigos de saída | `docs/spec/errors/flavor.md#81-errors-and-exit-codes` | moved |
| 8.2 Configuração persistida | `docs/spec/config/flavor.md#82-persisted-configuration` | moved |
| 9. Estrutura do código | `docs/ARCHITECTURE.md#code-layout` | moved |
| 10. Empacotamento | `docs/spec/packaging/flavor.md#behavior` | moved |
| 11. Testes | `docs/ARCHITECTURE.md#tests` | moved |
| 12. Critérios de aceitação | `## Acceptance` of the owning Flavor, item text "12.N …" (12.27 in `docs/ARCHITECTURE.md#tests`) | moved |
| 13. Decisões e pendências | `docs/DECISIONS.md` | moved |
| Apêndice A — Bibliotecas de interface avaliadas | `docs/spec/wizard-screen/rise.md#discarded-alternatives` | moved |
| (no old number) Kitchen files in `bakery/kitchen/` | `docs/spec/kitchen/flavor.md#behavior` | decision |
| (no old number) Baker definitions in `bakery/bakers/` | `docs/spec/bakers/flavor.md#behavior` | decision |
| (no old number) Recipes in `bakery/cookbook/` | `docs/spec/cookbook/flavor.md#behavior` | decision |
