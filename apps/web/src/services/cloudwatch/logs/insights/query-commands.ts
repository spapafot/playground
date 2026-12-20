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

/** Logs Insights takes up to five log group name prefixes in a query's scope. */
export const MAX_NAME_PREFIXES = 5;
const NAME_PREFIX_PATTERN = /^[\w#./-]+$/;

/** The prefixes of the "Log group name prefix" filter's text: comma-separated, without repeats. */
export function parseNamePrefixes(text: string): string[] {
  return [...new Set(text.split(',').map((prefix) => prefix.trim()))].filter(
    (prefix) => prefix !== '',
  );
}

/** Why the prefix filter's text can't scope a query, or null. */
export function namePrefixError(text: string): string | null {
  const prefixes = parseNamePrefixes(text);
  if (prefixes.length === 0) return 'Enter a log group name prefix, or remove the filter.';
  if (prefixes.length > MAX_NAME_PREFIXES) {
    return `Enter up to ${MAX_NAME_PREFIXES} prefixes.`;
  }
  if (prefixes.some((prefix) => !NAME_PREFIX_PATTERN.test(prefix))) {
    return 'Log group names use letters, numbers and the characters . - _ / #.';
  }
  return null;
}

/**
 * The log groups a tab's scope offers: those of its log class, and with the prefix filter
 * (null when it is not added) those whose names start with one of its prefixes.
 */
export function logGroupsInScope(
  logGroups: readonly LogGroupSummary[],
  logClass: InsightsLogClass,
  namePrefixText: string | null,
): LogGroupSummary[] {
  const ofClass = logGroupsOfClass(logGroups, logClass);
  if (namePrefixText === null || namePrefixError(namePrefixText) !== null) return ofClass;
  const prefixes = parseNamePrefixes(namePrefixText);
  return ofClass.filter((group) => prefixes.some((prefix) => group.name.startsWith(prefix)));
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
