import {
  type CloudWatchLogsClient,
  DescribeQueriesCommand,
  GetQueryResultsCommand,
  type QueryInfo,
  type QueryStatistics,
  type ResultField,
  StartQueryCommand,
  StopQueryCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { createLookupTablesService } from './lookup-tables-service.js';

const MS_PER_SECOND = 1000;
/** Every record carries this pointer to its log event; the console hides it, as Playground does. */
const RECORD_POINTER_FIELD = '@ptr';
/** How many of the newest queries Query history shows (one DescribeQueries page). */
export const QUERY_HISTORY_SIZE = 50;

export interface StartQueryInput {
  queryString: string;
  /** Names or ARNs; empty when the query names its log groups in a SOURCE command. */
  logGroupNames: string[];
  /** Epoch milliseconds. */
  startTime: number;
  /** Epoch milliseconds. */
  endTime: number;
  limit?: number;
}

export interface QueryStatisticsSummary {
  recordsMatched: number;
  recordsScanned: number;
  bytesScanned: number;
}

export interface QueryResult {
  id: string;
  /** Scheduled, Running, Complete, Failed, Cancelled, Timeout or Unknown. */
  status: string;
  /** Every field of the records, in the order they first appear, without @ptr. */
  fields: string[];
  records: Record<string, string>[];
  statistics: QueryStatisticsSummary | null;
}

export interface QuerySummary {
  id: string;
  /** As DescribeQueries answers it; the emulator puts a SOURCE clause in front. */
  queryString: string;
  status: string;
  createTime: string | null;
  logGroupName: string | null;
}

function toRecord(fields: ResultField[]): Record<string, string> {
  return Object.fromEntries(
    fields
      .filter((field) => field.field !== undefined && field.field !== RECORD_POINTER_FIELD)
      .map((field) => [field.field ?? '', field.value ?? '']),
  );
}

function toStatistics(statistics: QueryStatistics | undefined): QueryStatisticsSummary | null {
  if (!statistics) return null;
  return {
    recordsMatched: statistics.recordsMatched ?? 0,
    recordsScanned: statistics.recordsScanned ?? 0,
    bytesScanned: statistics.bytesScanned ?? 0,
  };
}

export function toQueryResult(
  id: string,
  status: string | undefined,
  results: ResultField[][] | undefined,
  statistics: QueryStatistics | undefined,
): QueryResult {
  const records = (results ?? []).map(toRecord);
  const fields = [...new Set(records.flatMap((record) => Object.keys(record)))];
  return { id, status: status ?? 'Unknown', fields, records, statistics: toStatistics(statistics) };
}

export function toQuerySummary(query: QueryInfo): QuerySummary {
  return {
    id: query.queryId ?? '',
    queryString: query.queryString ?? '',
    status: query.status ?? 'Unknown',
    createTime: query.createTime === undefined ? null : new Date(query.createTime).toISOString(),
    logGroupName: query.logGroupName ?? null,
  };
}

export function createInsightsService(getClient: () => CloudWatchLogsClient) {
  /** StartQuery counts in seconds; the range is widened to whole seconds so no event is lost. */
  async function startQuery(input: StartQueryInput): Promise<string> {
    const response = await getClient().send(
      new StartQueryCommand({
        queryString: input.queryString,
        logGroupIdentifiers: input.logGroupNames.length > 0 ? input.logGroupNames : undefined,
        startTime: Math.floor(input.startTime / MS_PER_SECOND),
        endTime: Math.ceil(input.endTime / MS_PER_SECOND),
        limit: input.limit,
      }),
    );
    return response.queryId ?? '';
  }

  async function getQueryResults(queryId: string): Promise<QueryResult> {
    const response = await getClient().send(new GetQueryResultsCommand({ queryId }));
    return toQueryResult(queryId, response.status, response.results, response.statistics);
  }

  async function listQueries(): Promise<QuerySummary[]> {
    const response = await getClient().send(
      new DescribeQueriesCommand({ maxResults: QUERY_HISTORY_SIZE }),
    );
    return (response.queries ?? [])
      .map(toQuerySummary)
      .sort((first, second) => (second.createTime ?? '').localeCompare(first.createTime ?? ''));
  }

  /** A query that already ended is refused by the service with its final status. */
  async function stopQuery(queryId: string): Promise<void> {
    await getClient().send(new StopQueryCommand({ queryId }));
  }

  return {
    startQuery,
    getQueryResults,
    listQueries,
    stopQuery,
    // The lookup command of a query joins these tables, so they live with the queries
    lookupTables: createLookupTablesService(getClient),
  };
}

export type InsightsService = ReturnType<typeof createInsightsService>;
