import type { LogGroupSummary } from '../logs-types';

/** The classes Logs Insights can query; Delivery log groups cannot be queried. */
export type InsightsLogClass = 'STANDARD' | 'INFREQUENT_ACCESS';

export const DEFAULT_LOG_CLASS: InsightsLogClass = 'STANDARD';

/** The "Log class" filter's choices; the console calls INFREQUENT_ACCESS "Essentials". */
export const LOG_CLASS_OPTIONS: ReadonlyArray<{ value: InsightsLogClass; label: string }> = [
  { value: 'STANDARD', label: 'Standard' },
  { value: 'INFREQUENT_ACCESS', label: 'Essentials' },
];

/** The log groups the "Log class" filter lets the query use. */
export function logGroupsOfClass(
  logGroups: readonly LogGroupSummary[],
  logClass: InsightsLogClass,
): LogGroupSummary[] {
  return logGroups.filter((group) => group.logGroupClass === logClass);
}

/** The pipeline's commands, split on pipes outside quotes and regular expressions. */
export function splitCommands(queryText: string): string[] {
  const commands: string[] = [];
  let current = '';
  let quote: string | null = null;
  for (const character of queryText) {
    if (quote) {
      if (character === quote) quote = null;
    } else if (character === '"' || character === "'" || character === '`') {
      quote = character;
    } else if (character === '|') {
      commands.push(current.trim());
      current = '';
      continue;
    }
    current += character;
  }
  commands.push(current.trim());
  return commands.filter((command) => command.length > 0);
}

function commandName(command: string): string {
  return command.split(/\s/, 1)[0]?.toLowerCase() ?? '';
}

function joinCommands(commands: readonly string[]): string {
  return commands.join('\n| ');
}

export const PATTERN_COMMAND = 'pattern @message';
export const DEFAULT_STATS_COMMAND = 'stats count(*) by bin(5m)';
const TRAILING_COMMANDS = new Set(['sort', 'limit']);

export function hasCommand(queryText: string, name: string): boolean {
  return splitCommands(queryText).some((command) => commandName(command) === name);
}

/** "Analyze patterns": the query with `pattern @message` at the end, unless it has one. */
export function withPatternCommand(queryText: string): string {
  if (hasCommand(queryText, 'pattern')) return queryText;
  return joinCommands([...splitCommands(queryText), PATTERN_COMMAND]);
}

/**
 * "Add stats to visualize": events counted per 5 minutes. Logs Insights refuses sort or limit
 * before the last stats command, so the query's trailing sort and limit commands go.
 */
export function withStatsCommand(queryText: string): string {
  if (hasCommand(queryText, 'stats')) return queryText;
  const commands = splitCommands(queryText);
  while (commands.length > 0 && TRAILING_COMMANDS.has(commandName(commands.at(-1) ?? ''))) {
    commands.pop();
  }
  return joinCommands([...commands, DEFAULT_STATS_COMMAND]);
}
