import { parseLines } from '../identity-memory/identity-memory-format';

// The emulator's rule (docs/screens/agentcore-evaluations.md "Emulator behaviour")
const LOG_GROUP_PATTERN = /^[.\-_/#A-Za-z0-9]+$/;

/** The service takes the names of log groups or prefixes of them, not both and not neither. */
export type LogGroupChoice = 'NAMES' | 'PREFIXES';

export interface LogGroupValues {
  logGroupChoice: LogGroupChoice;
  /** One per line. */
  logGroups: string;
}

export function logGroupsError(text: string): string | undefined {
  const names = parseLines(text);
  if (names.length === 0) return 'Enter at least one.';
  return names.every((name) => LOG_GROUP_PATTERN.test(name))
    ? undefined
    : 'Use letters, numbers and the characters . - _ / # in each name.';
}

/** Both lists, so that a save also clears the kind that is no longer chosen. */
export function toLogGroupLists({ logGroupChoice, logGroups }: LogGroupValues) {
  const names = parseLines(logGroups);
  const hasNames = logGroupChoice === 'NAMES';
  return {
    logGroupNames: hasNames ? names : [],
    logGroupNamePrefixes: hasNames ? [] : names,
  };
}
