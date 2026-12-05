import { request } from '../../../api/client';
import type {
  CreatedLogResource,
  CreateLogGroupInput,
  FilteredLogEventsPage,
  FilterLogEventsOptions,
  GetLogEventsOptions,
  LogEventsPage,
  LogGroupDetail,
  LogGroupSummary,
  LogStreamPage,
} from './logs-types';

type QueryValue = string | number | boolean | undefined;

/** Builds "?a=1&b=2" from the defined values; repeated names come from repeated entries. */
export function toQueryString(entries: ReadonlyArray<[string, QueryValue]>): string {
  const parts = entries
    .filter((entry): entry is [string, string | number | boolean] => entry[1] !== undefined)
    .map(([name, value]) => `${name}=${encodeURIComponent(String(value))}`);
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

/** API paths address log groups and streams by their URL-encoded names. */
export function logGroupApiPath(logGroupName: string): string {
  return `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`;
}

export function logStreamApiPath(logGroupName: string, logStreamName: string): string {
  return `${logGroupApiPath(logGroupName)}/streams/${encodeURIComponent(logStreamName)}`;
}

export function logStreamsApiUrl(
  logGroupName: string,
  options: { nextToken?: string; prefix?: string } = {},
): string {
  return `${logGroupApiPath(logGroupName)}/streams${toQueryString([
    ['nextToken', options.nextToken],
    ['prefix', options.prefix],
  ])}`;
}

export function logEventsApiUrl(
  logGroupName: string,
  logStreamName: string,
  options: GetLogEventsOptions,
): string {
  return `${logStreamApiPath(logGroupName, logStreamName)}/events${toQueryString([
    ['startFromHead', options.startFromHead],
    ['nextToken', options.nextToken],
    ['startTime', options.startTime],
    ['endTime', options.endTime],
    ['limit', options.limit],
  ])}`;
}

export function filterLogEventsApiUrl(
  logGroupName: string,
  options: FilterLogEventsOptions,
): string {
  const streamEntries = (options.logStreamNames ?? []).map((name): [string, QueryValue] => [
    'logStreamName',
    name,
  ]);
  return `${logGroupApiPath(logGroupName)}/events${toQueryString([
    ['filterPattern', options.filterPattern || undefined],
    ...streamEntries,
    ['startTime', options.startTime],
    ['endTime', options.endTime],
    ['nextToken', options.nextToken],
    ['limit', options.limit],
  ])}`;
}

export const logsApi = {
  listLogGroups: async (): Promise<LogGroupSummary[]> => {
    const body = await request<{ logGroups: LogGroupSummary[] }>('/cloudwatch/log-groups');
    return body.logGroups;
  },

  getLogGroup: async (logGroupName: string): Promise<LogGroupDetail> => {
    const body = await request<{ logGroup: LogGroupDetail }>(logGroupApiPath(logGroupName));
    return body.logGroup;
  },

  createLogGroup: (input: CreateLogGroupInput): Promise<CreatedLogResource> =>
    request<CreatedLogResource>('/cloudwatch/log-groups', { method: 'POST', body: input }),

  deleteLogGroup: (logGroupName: string): Promise<void> =>
    request<void>(logGroupApiPath(logGroupName), { method: 'DELETE' }),

  /** Null removes the retention policy, which is "Never expire". */
  setRetention: (logGroupName: string, retentionInDays: number | null): Promise<void> =>
    request<void>(`${logGroupApiPath(logGroupName)}/retention`, {
      method: 'PUT',
      body: { retentionInDays },
    }),

  setDeletionProtection: (logGroupName: string, enabled: boolean): Promise<void> =>
    request<void>(`${logGroupApiPath(logGroupName)}/deletion-protection`, {
      method: 'PUT',
      body: { enabled },
    }),

  /** Replaces the whole tag set of the log group; an empty object removes every tag. */
  setTags: (logGroupName: string, tags: Record<string, string>): Promise<void> =>
    request<void>(`${logGroupApiPath(logGroupName)}/tags`, { method: 'PUT', body: { tags } }),

  listLogStreams: (
    logGroupName: string,
    options: { nextToken?: string; prefix?: string } = {},
  ): Promise<LogStreamPage> => request<LogStreamPage>(logStreamsApiUrl(logGroupName, options)),

  createLogStream: (logGroupName: string, logStreamName: string): Promise<CreatedLogResource> =>
    request<CreatedLogResource>(`${logGroupApiPath(logGroupName)}/streams`, {
      method: 'POST',
      body: { name: logStreamName },
    }),

  deleteLogStream: (logGroupName: string, logStreamName: string): Promise<void> =>
    request<void>(logStreamApiPath(logGroupName, logStreamName), { method: 'DELETE' }),

  getLogEvents: (
    logGroupName: string,
    logStreamName: string,
    options: GetLogEventsOptions,
  ): Promise<LogEventsPage> =>
    request<LogEventsPage>(logEventsApiUrl(logGroupName, logStreamName, options)),

  filterLogEvents: (
    logGroupName: string,
    options: FilterLogEventsOptions,
  ): Promise<FilteredLogEventsPage> =>
    request<FilteredLogEventsPage>(filterLogEventsApiUrl(logGroupName, options)),
};
