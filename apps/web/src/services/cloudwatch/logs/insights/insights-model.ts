import { formatStoredBytes } from '../logs-format';
import type { AbsoluteRange, RelativeRangeOption } from '../log-events/log-events-model';
import { EMPTY_EDITOR_HISTORY, type EditorHistory, recordEdit } from './editor-undo';
import type { QueryStatistics, QueryStatus } from './insights-types';
import { DEFAULT_LOG_CLASS, type InsightsLogClass } from './query-commands';
import type { OpenedSavedQuery } from './saved-queries-api';
import { DEFAULT_TOP_N_SETTINGS, type TopNSettings } from './top-n';

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;
const PERCENT = 100;

/**
 * The quick ranges of the Log Analytics editor (capture 14); each one ends now. The console's
 * first range, "5m", is left out: Cloudscape's segmented control lays out at most six segments
 * in a row and wraps the seventh onto a line of its own.
 */
export const INSIGHTS_RANGES: ReadonlyArray<RelativeRangeOption> = [
  { id: '30m', label: '30m', description: '30 Minutes', durationMs: 30 * MS_PER_MINUTE },
  { id: '1h', label: '1h', description: '1 Hour', durationMs: MS_PER_HOUR },
  { id: '3h', label: '3h', description: '3 Hours', durationMs: 3 * MS_PER_HOUR },
  { id: '12h', label: '12h', description: '12 Hours', durationMs: 12 * MS_PER_HOUR },
  { id: '1d', label: '1d', description: '1 Day', durationMs: MS_PER_DAY },
  { id: '1w', label: '1w', description: '1 Week', durationMs: 7 * MS_PER_DAY },
];

export const DEFAULT_RANGE_ID = '1h';

/**
 * The console's default query without its first line, `SOURCE logGroups(namePrefix: [], class:
 * "STANDARD") START=-1h END=0s`: the emulator scans no log group for an empty namePrefix and
 * takes the time range from StartQuery's parameters, so Playground sends the log group filter
 * and the quick range as parameters instead.
 */
export const DEFAULT_QUERY = [
  'fields @timestamp, @message',
  '| sort @timestamp desc',
  '| limit 10000',
].join('\n');

/** StartQuery takes at most 50 log groups. */
export const MAX_QUERY_LOG_GROUPS = 50;

export interface SampleQuery {
  title: string;
  query: string;
}

/** The welcome panel's "Try a query" samples that the emulator runs (line_format and rare fail). */
export const SAMPLE_QUERIES: ReadonlyArray<SampleQuery> = [
  {
    title: '25 most recently added log events',
    query: ['fields @timestamp, @message', '| sort @timestamp desc', '| limit 25'].join('\n'),
  },
  {
    title: 'List of log events that are not exceptions',
    query: [
      'fields @timestamp, @message',
      '| filter @message not like /Exception/',
      '| sort @timestamp desc',
      '| limit 20',
    ].join('\n'),
  },
];

const RUNNING_STATUSES = new Set<QueryStatus>(['Scheduled', 'Running']);

/** True until GetQueryResults reports Complete, Failed, Cancelled, Timeout or Unknown. */
export function isQueryRunning(status: QueryStatus | undefined): boolean {
  return status === undefined || RUNNING_STATUSES.has(status);
}

const FAILED_STATUS_TEXT: Record<string, string> = {
  Failed: 'The query failed.',
  Cancelled: 'The query was cancelled.',
  Timeout: 'The query timed out.',
  Unknown: 'The query ended with an unknown status.',
};

/** The alert text for a query that ended without results, or null for a complete one. */
export function failedStatusText(status: QueryStatus): string | null {
  if (status === 'Complete' || isQueryRunning(status)) return null;
  return FAILED_STATUS_TEXT[status] ?? `The query ended with the status ${status}.`;
}

/** The StartQuery window: the custom range when one is set, else the quick range ending now. */
export function toQueryWindow(
  rangeId: string,
  now: number = Date.now(),
  customRange: AbsoluteRange | null = null,
): { startTime: number; endTime: number } {
  if (customRange) return { startTime: customRange.startTime, endTime: customRange.endTime };
  const range =
    INSIGHTS_RANGES.find((candidate) => candidate.id === rangeId) ??
    INSIGHTS_RANGES.find((candidate) => candidate.id === DEFAULT_RANGE_ID);
  return { startTime: now - (range?.durationMs ?? MS_PER_HOUR), endTime: now };
}

const SOURCE_COMMAND_PATTERN = /^\s*SOURCE\b/i;

/** A query that starts with SOURCE names its own log groups; the filter is not sent then. */
export function hasSourceCommand(queryText: string): boolean {
  return SOURCE_COMMAND_PATTERN.test(queryText);
}

export interface RunScope {
  queryText: string;
  /** The log group filter; empty is "All log groups". */
  selectedLogGroupNames: readonly string[];
  /** Every log group, for "All log groups". */
  allLogGroupNames: readonly string[];
}

export type RunPlan = { logGroupNames: string[] } | { error: string };

/** The log groups a run sends, or why the query cannot run. */
export function planRun({ queryText, selectedLogGroupNames, allLogGroupNames }: RunScope): RunPlan {
  if (!queryText.trim()) return { error: 'Enter a query.' };
  if (hasSourceCommand(queryText)) return { logGroupNames: [] };
  const logGroupNames =
    selectedLogGroupNames.length > 0 ? [...selectedLogGroupNames] : [...allLogGroupNames];
  if (logGroupNames.length === 0) {
    return { error: 'There are no log groups to query. Create a log group first.' };
  }
  if (logGroupNames.length > MAX_QUERY_LOG_GROUPS) {
    return {
      error: `A query can search up to ${MAX_QUERY_LOG_GROUPS} log groups. Choose the log groups to query in the log group filter.`,
    };
  }
  return { logGroupNames };
}

// The emulator appends its Java SDK's request details to every error message
const SERVICE_DETAILS_SUFFIX = /\s*\(Service: AWSLogs;[^)]*\)\s*$/;

export function cleanQueryErrorMessage(message: string): string {
  return message.replace(SERVICE_DETAILS_SUFFIX, '');
}

const INSIGHTS_TIMESTAMP_PATTERN = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(\.\d+)?)$/;

/** Logs Insights writes @timestamp as "2026-12-08 18:07:08.526" in UTC; null for other text. */
export function insightsTimestampToIso(value: string): string | null {
  const match = INSIGHTS_TIMESTAMP_PATTERN.exec(value);
  return match ? `${match[1]}T${match[2]}Z` : null;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/** The console's statistics line, without the duration that GetQueryResults does not give. */
export function formatQueryStatistics(
  statistics: QueryStatistics | null,
  shownCount: number,
): string[] {
  if (!statistics) return [];
  return [
    `Showing ${shownCount} of ${plural(statistics.recordsMatched, 'record')} matched`,
    `${plural(statistics.recordsScanned, 'record')} (${formatStoredBytes(statistics.bytesScanned)}) scanned`,
  ];
}

export interface DiscoveredField {
  name: string;
  /** Share of the records that have the field, rounded to a whole percent. */
  percent: number;
}

/** The fields of the results, each with the share of records that hold it. */
export function discoverFields(
  fields: readonly string[],
  records: ReadonlyArray<Record<string, string>>,
): DiscoveredField[] {
  if (records.length === 0) return [];
  return fields.map((name) => ({
    name,
    percent: Math.round(
      (records.filter((record) => name in record).length / records.length) * PERCENT,
    ),
  }));
}

// DescribeQueries answers the emulator's own form of a query, with one quoted name per log group:
// SOURCE "<group>", "<group>" START=<ms> END=<ms> | ...
const HISTORY_SOURCE_PATTERN =
  /^SOURCE\s+((?:"[^"]*"\s*,\s*)*"[^"]*")\s+START=\d+\s+END=\d+\s*\|\s*/;
const QUOTED_NAME_PATTERN = /"([^"]*)"/g;

/** A query from Query history as the editor takes it: the log group goes back to the filter. */
export function parseHistoryQuery(queryString: string): {
  queryText: string;
  logGroupNames: string[];
} {
  const match = HISTORY_SOURCE_PATTERN.exec(queryString);
  if (!match) return { queryText: queryString, logGroupNames: [] };
  const quotedNames = match[1] ?? '';
  return {
    queryText: queryString.slice(match[0].length),
    logGroupNames: Array.from(
      quotedNames.matchAll(QUOTED_NAME_PATTERN),
      (name) => name[1] ?? '',
    ).filter((name) => name !== ''),
  };
}

/** A query tab holds the editor; a Top N tab ranks the values of one field. */
export type QueryTabKind = 'query' | 'top-n';

export interface QueryTab {
  id: string;
  kind: QueryTabKind;
  /** "Query 1", "Top N 2", ... */
  title: string;
  queryText: string;
  /** The editor's Undo and Redo steps. */
  editorHistory: EditorHistory;
  /** What a Top N tab ranks; query tabs keep the default. */
  topN: TopNSettings;
  logGroupNames: string[];
  rangeId: string;
  /** A custom absolute range; it replaces the quick range while set. */
  customRange: AbsoluteRange | null;
  /** The "Log class" filter: which log groups "All log groups" and the log group filter offer. */
  logClass: InsightsLogClass;
  /** The "Log group name prefix" filter's text (comma-separated); null while it is not added. */
  namePrefixText: string | null;
  /** The saved query this tab was opened from or saved as; Save updates it. */
  savedQuery: OpenedSavedQuery | null;
  /** The last query this tab started; its results are polled by ID. */
  queryId: string | null;
  /** The text of that query, which the Visualization tab charts. */
  ranQueryText: string;
  /** Why the last Run did not start a query. */
  runError: string | null;
}

const TAB_TITLE_PREFIXES: Record<QueryTabKind, string> = { query: 'Query ', 'top-n': 'Top N ' };

function tabNumber(tab: QueryTab): number {
  return Number(tab.id.slice(tab.id.lastIndexOf('-') + 1)) || 0;
}

export function createQueryTab(
  existingTabs: readonly QueryTab[],
  overrides: Partial<Omit<QueryTab, 'id' | 'title'>> = {},
): QueryTab {
  const number = Math.max(0, ...existingTabs.map(tabNumber)) + 1;
  const kind = overrides.kind ?? 'query';
  return {
    id: `query-${number}`,
    kind,
    title: `${TAB_TITLE_PREFIXES[kind]}${number}`,
    queryText: DEFAULT_QUERY,
    editorHistory: EMPTY_EDITOR_HISTORY,
    topN: DEFAULT_TOP_N_SETTINGS,
    logGroupNames: [],
    rangeId: DEFAULT_RANGE_ID,
    customRange: null,
    logClass: DEFAULT_LOG_CLASS,
    namePrefixText: null,
    savedQuery: null,
    queryId: null,
    ranQueryText: '',
    runError: null,
    ...overrides,
  };
}

/** A change to a tab; `typed` marks a change of the query that came from typing in the editor. */
export type QueryTabChanges = Partial<QueryTab> & { typed?: boolean };

/** Applies changes to a tab and records a new query text as an Undo step. */
export function applyTabChanges(tab: QueryTab, changes: QueryTabChanges, now: number): QueryTab {
  const { typed = false, ...tabChanges } = changes;
  const isNewText = tabChanges.queryText !== undefined && tabChanges.queryText !== tab.queryText;
  if (!isNewText || tabChanges.editorHistory !== undefined) return { ...tab, ...tabChanges };
  return {
    ...tab,
    ...tabChanges,
    editorHistory: recordEdit(tab.editorHistory, tab.queryText, now, typed),
  };
}
