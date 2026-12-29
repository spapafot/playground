import type { ParameterVersion } from '../ssm-types';

export const MAX_LABELS = 10;
const LABEL_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;
const REFUSED_START_PATTERN = /^(\d|aws|ssm)/i;

function labelError(label: string, others: readonly string[]): string | null {
  if (label === '') return 'Enter a label.';
  if (!LABEL_PATTERN.test(label)) {
    return 'Use up to 100 letters, numbers, periods, hyphens and underscores.';
  }
  if (REFUSED_START_PATTERN.test(label)) {
    return "A label can't begin with a number, aws or ssm.";
  }
  return others.includes(label) ? 'This label is already in the list.' : null;
}

/** One entry per row: its message, or null when it is valid. */
export function validateLabels(labels: readonly string[]): Array<string | null> {
  return labels.map((label, index) => labelError(label, labels.slice(0, index)));
}

/** The other version that a label is on now, which loses it. */
export function currentVersionOf(
  label: string,
  editedVersion: number,
  versions: readonly ParameterVersion[],
): number | undefined {
  return versions.find(({ version, labels }) => version !== editedVersion && labels.includes(label))
    ?.version;
}
