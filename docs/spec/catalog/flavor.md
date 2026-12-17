# Skill catalog

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

O catálogo fica em `src/skills/`, uma pasta por skill, em inglês.

```
src/skills/<nome>/SKILL.md   # + references/, scripts/, templates/, agents/
```

Exemplos: `fsd-flavor/`, `fsd-ui-approval/`, `fsd-nook-tasks/`. A `fsd-nook-tasks` ensina o agente a trabalhar com as tasks do `nook/` (4.5): ler o `plan.md`, quebrar o plano em passos com `fsd task step add`, marcar cada passo com `start`/`done` pelos comandos (nunca editar o `status` nem mover pastas à mão), e **pedir a confirmação do usuário antes de `fsd task done`**. `archive` fica só com o usuário. Uma pasta de `src/skills/` sem `SKILL.md` **não faz parte do catálogo** e é ignorada pela CLI.

Regras:

- O identificador da skill é o nome da pasta `src/skills/<nome>`; ele deve ser igual ao `name` do frontmatter do `SKILL.md`. A skill é instalada como `<destino>/<nome>/`.
- Todo `SKILL.md` tem frontmatter com `name`, `description` e **`metadata.version`** (semver 2.0.0, aceita pré-release: `1.0.0`, `1.0.0-alpha.2`). Skill sem `metadata.version` válido é erro de catálogo.

  ```yaml
  ---
  name: fsd-ui-approval
  description: ...
  metadata:
    author: Frederico Jacobi
    version: "1.0.0-alpha.2"
  ---
  ```
- O catálogo é lido do próprio pacote (resolvido relativo ao módulo, via `import.meta.url`), nunca do `cwd`.
- **Não são copiados** para o destino: `evals/` e `README.md` (em qualquer nível da skill). Todo o resto (`references/`, `scripts/`, `templates/`, `agents/`) é copiado como está.
- Mudar o conteúdo de uma skill **exige subir o `metadata.version`**, senão a instalação não enxerga a mudança e não faz `upgrade`.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Acceptance

None
