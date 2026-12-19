// Steps and progress of the wizard flows (SPEC 6.2, 6.4). Pure functions.

/** The two flows of the wizard. */
export type Flow = 'install' | 'uninstall';
/** A step of a flow. */
export type StepId = 'scope' | 'skills' | 'conflicts' | 'update' | 'theme' | 'summary';

/**
 * The steps of a flow (SPEC 6.2). Conflicts is a conditional step: the Install total is 6 or 5.
 *
 * @param flow Install or Uninstall.
 * @param conflictsApply Whether a chosen skill has a same-name skill in the way.
 * @returns The step ids, in order.
 */
export function stepsFor(flow: Flow, conflictsApply = false): StepId[] {
  if (flow === 'uninstall') {
    return ['scope', 'skills', 'summary'];
  }
  const steps: StepId[] = ['scope', 'skills'];
  if (conflictsApply) {
    steps.push('conflicts');
  }
  steps.push('update', 'theme', 'summary');
  return steps;
}

// Completed steps over total. The bar is full only once the last step (summary) is concluded.
export function progressFraction(steps: StepId[], current: StepId, concluded = false): number {
  const index = steps.indexOf(current);
  if (index < 0 || steps.length === 0) {
    return 0;
  }
  return (concluded ? index + 1 : index) / steps.length;
}

export function stepLabel(steps: StepId[], current: StepId): string {
  return `step ${steps.indexOf(current) + 1} of ${steps.length}`;
}
