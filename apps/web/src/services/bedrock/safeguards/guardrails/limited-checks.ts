import type { LimitedAction, LimitedCheck } from '../safeguards-types';

/** The one managed word list. */
export const PROFANITY_LIST = 'PROFANITY';

const ACTION_TEXT: Record<LimitedAction, string> = {
  OFF: 'off',
  NONE: 'detect only',
  ANONYMIZE: 'mask',
  BLOCK: 'block',
};

/** "Prompts: off. Responses: detect only", or undefined when the entry works as it says. */
export function limitText(
  limitedChecks: readonly LimitedCheck[],
  list: LimitedCheck['list'],
  entry: string,
): string | undefined {
  const limit = limitedChecks.find((check) => check.list === list && check.entry === entry);
  if (!limit) return undefined;
  const { prompts, responses } = limit;
  if (prompts && prompts === responses) return `Prompts and responses: ${ACTION_TEXT[prompts]}`;
  return [
    prompts && `Prompts: ${ACTION_TEXT[prompts]}`,
    responses && `Responses: ${ACTION_TEXT[responses]}`,
  ]
    .filter(Boolean)
    .join('. ');
}

/** A renamed topic or regex keeps its limits under its new name. */
export function renameLimits(
  limitedChecks: readonly LimitedCheck[],
  list: LimitedCheck['list'],
  rows: ReadonlyArray<{ name: string; storedName?: string }>,
): LimitedCheck[] {
  return limitedChecks.flatMap((check) => {
    if (check.list !== list) return [check];
    return rows
      .filter(({ name, storedName }) => (storedName ?? name) === check.entry)
      .map(({ name }) => ({ ...check, entry: name.trim() }));
  });
}
