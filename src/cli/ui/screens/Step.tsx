import { Text } from 'ink';
import type { Scope } from '../../core/scope.js';
import { conflictChoiceOf, type InstallChoices } from '../../wizard/choices.js';
import { conflictWhere, unlinkedAvailable, type InstalledRow, type SkillRow } from '../../wizard/queries.js';
import type { Flow, StepId } from '../../wizard/steps.js';
import { Conflicts } from '../components/Conflicts.js';
import { Pick } from '../components/Pick.js';
import { CONFLICT_CHOICE_TEXT } from '../labels.js';
import { DEFAULT_THEME, themes, tint, useTheme } from '../theme.js';

// The body of one step of a flow (SPEC 6.2, 6.8). It shows the choices and reports changes; the App owns them.
export interface StepProps {
  step: StepId;
  flow: Flow;
  choices: InstallChoices;
  onChoices: (patch: Partial<InstallChoices>) => void;
  removal: string[];
  onRemoval: (names: string[]) => void;
  catalog: SkillRow[];
  installed: InstalledRow[];
  conflicts: string[];
  // The `.gitignore` line of the summary, computed in wizard/queries.ts (null: nothing to show).
  gitignoreNote: string | null;
  maxRows: number;
}

/**
 * The body of one wizard step: the list, the choices or the summary of that step.
 *
 * @param props The step, the flow, the choices and what the step lists.
 * @returns The step's body.
 */
export function Step(props: StepProps) {
  const { step, flow, choices, onChoices, removal, onRemoval, catalog, installed, conflicts, maxRows } = props;
  switch (step) {
    case 'scope':
      return (
        <Pick
          maxRows={maxRows}
          multi={false}
          selected={[choices.scope]}
          onChange={([value]) => {
            onChoices({ scope: (value as Scope) ?? 'global', skills: catalog.map((row) => row.name), conflicts: {} });
            onRemoval([]);
          }}
          options={[
            { value: 'global', label: 'Global', hint: '~/.fsd/skills' },
            { value: 'project', label: 'Local', hint: './.fsd/skills' },
          ]}
        />
      );
    case 'skills':
      if (flow === 'uninstall') {
        if (installed.length === 0) {
          return <Text>nothing installed</Text>;
        }
        return (
          <Pick
            maxRows={maxRows}
            multi
            withAll
            selected={removal}
            onChange={onRemoval}
            options={installed.map((row) => ({
              value: row.name,
              label: row.name,
              hint: `${row.version} ${row.state}`,
            }))}
          />
        );
      }
      return (
        <Pick
          maxRows={maxRows}
          multi
          withAll
          selected={choices.skills}
          onChange={(skills) => onChoices({ skills })}
          options={catalog.map((row) => ({
            value: row.name,
            label: row.name,
            hint: `${row.version} ${row.state}`,
          }))}
        />
      );
    case 'conflicts':
      return (
        <Conflicts
          rows={conflicts.map((name) => ({
            name,
            paths: conflictWhere(choices, name),
            canUnlinked: unlinkedAvailable(choices, name),
          }))}
          choices={choices.conflicts}
          onChange={(name, choice) => onChoices({ conflicts: { ...choices.conflicts, [name]: choice } })}
        />
      );
    case 'update': {
      const selected = [
        ...(choices.autoUpdate ? ['autoUpdate'] : []),
        ...(choices.updateSkills ? ['updateSkills'] : []),
      ];
      return (
        <Pick
          maxRows={maxRows}
          multi
          selected={selected}
          onChange={(next) =>
            onChoices({ autoUpdate: next.includes('autoUpdate'), updateSkills: next.includes('updateSkills') })
          }
          options={[
            { value: 'autoUpdate', label: 'Update the CLI when `fsd init` opens' },
            { value: 'updateSkills', label: 'Make `fsd update` update the skills too' },
          ]}
        />
      );
    }
    case 'theme':
      return (
        <Pick
          maxRows={maxRows}
          multi={false}
          selected={[choices.theme]}
          onChange={([value]) => onChoices({ theme: value ?? DEFAULT_THEME })}
          options={Object.entries(themes).map(([id, t]) => ({ value: id, label: t.label }))}
        />
      );
    case 'summary':
      return <Summary {...props} />;
  }
}

function Summary({ flow, choices, removal, conflicts, gitignoreNote }: StepProps) {
  const { palette, color } = useTheme();
  if (flow === 'uninstall') {
    return (
      <>
        <Text>Remove from {choices.scope === 'global' ? 'global' : 'local'} scope:</Text>
        {removal.map((name) => (
          <Text key={name}> {name}</Text>
        ))}
      </>
    );
  }
  return (
    <>
      <Text>
        Scope: {choices.scope} · Theme: {themes[choices.theme]?.label}
      </Text>
      <Text>Skills: {choices.skills.join(', ')}</Text>
      <Text>
        CLI auto-update: {String(choices.autoUpdate)} · Update skills with `fsd update`: {String(choices.updateSkills)}
      </Text>
      {gitignoreNote ? <Text>{gitignoreNote}</Text> : null}
      {conflicts.map((name) => (
        <Text key={name} {...tint(palette.warning, color)}>
          Conflict {name}: {CONFLICT_CHOICE_TEXT[conflictChoiceOf(choices, name)]}
        </Text>
      ))}
    </>
  );
}
