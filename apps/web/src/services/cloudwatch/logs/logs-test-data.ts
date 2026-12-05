import {
  filterLogEventsApiUrl,
  logEventsApiUrl,
  logGroupApiPath,
  logStreamsApiUrl,
} from './logs-api';
import { EVENTS_PAGE_SIZE } from './logs-queries';
import type {
  FilteredLogEvent,
  FilterLogEventsOptions,
  LogEvent,
  LogGroupDetail,
  LogGroupSummary,
  LogStreamSummary,
} from './logs-types';

const ARN_PREFIX = 'arn:aws:logs:us-east-1:000000000000:log-group';
export const LAMBDA_GROUP_NAME = '/aws/lambda/my-fn';
export const LAMBDA_STREAM_NAME = '2026/11/14/[$LATEST]abc123';

export function createLogGroupSummary(
  name: string,
  overrides: Partial<LogGroupSummary> = {},
): LogGroupSummary {
  return {
    name,
    arn: `${ARN_PREFIX}:${name}:*`,
    creationTime: '2026-11-14T10:00:00.000Z',
    retentionInDays: null,
    storedBytes: 325,
    metricFilterCount: 0,
    logGroupClass: 'STANDARD',
    kmsKeyId: null,
    deletionProtection: false,
    ...overrides,
  };
}

export function createLogGroupDetail(
  name: string,
  overrides: Partial<LogGroupDetail> = {},
): LogGroupDetail {
  return { ...createLogGroupSummary(name), tags: {}, ...overrides };
}

export function createLogStream(
  name: string,
  overrides: Partial<LogStreamSummary> = {},
): LogStreamSummary {
  return {
    name,
    arn: `${ARN_PREFIX}:${LAMBDA_GROUP_NAME}:log-stream:${name}`,
    creationTime: '2026-11-14T10:00:00.000Z',
    firstEventTime: '2026-11-14T10:00:01.000Z',
    lastEventTime: '2026-11-14T10:05:09.000Z',
    lastIngestionTime: '2026-11-14T10:05:10.000Z',
    ...overrides,
  };
}

export function createLogEvent(timestamp: string, message: string): LogEvent {
  return { timestamp, ingestionTime: timestamp, message };
}

export function createFilteredEvent(
  id: string,
  logStreamName: string,
  timestamp: string,
  message: string,
): FilteredLogEvent {
  return { id, logStreamName, timestamp, ingestionTime: timestamp, message };
}

/** The API URLs the pages call, with the "/api" prefix that fetch sees. */
export const logsApiUrls = {
  logGroups: '/api/cloudwatch/log-groups',
  logGroup: (name: string) => `/api${logGroupApiPath(name)}`,
  logStreams: (name: string, options: { nextToken?: string; prefix?: string } = {}) =>
    `/api${logStreamsApiUrl(name, options)}`,
  streamEvents: (group: string, stream: string, nextToken?: string) =>
    `/api${logEventsApiUrl(group, stream, { nextToken, limit: EVENTS_PAGE_SIZE })}`,
  filteredEvents: (group: string, options: FilterLogEventsOptions) =>
    `/api${filterLogEventsApiUrl(group, { ...options, limit: EVENTS_PAGE_SIZE })}`,
};
