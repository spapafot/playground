import {
  GetQueryResultsCommand,
  StartQueryCommand,
  StopQueryCommand,
  type ResultField,
} from '@aws-sdk/client-cloudwatch-logs';
import { toFunctionConfiguration } from '../functions/function-mappers.js';
import { JSON_REPORT_TYPE } from '../invocations/invocation-report.js';
import { apiError, getConfiguration, isAwsError } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

const QUERY_POLL_INTERVAL_MS = 250;
const QUERY_DEADLINE_MS = 15_000;
const MS_PER_SECOND = 1000;
/** How many rows each log table of the Monitor tab shows. */
const TABLE_ROWS = 10;
/** Reports read to find the most expensive ones; Logs Insights here cannot do the math. */
const MAX_REPORT_ROWS = 1000;
const BYTES_PER_MB = 1_000_000;
const MB_PER_GB = 1024;
const GB_SECONDS_DECIMALS = 3;
const REQUEST_ID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

/** Keeps the log streams of one version, named "<date>/[<version>]<id>". */
function versionFilter(version: string | undefined): string[] {
  return version ? [`filter @logStream like /\\[${version}\\]/`] : [];
}

/**
 * Reports in both log formats: the Text format's REPORT line fills the @ fields, the JSON
 * format's record the record.* fields. The newest reports are kept, since a sort on one format's
 * field would put the other format's reports last.
 */
function mostExpensiveQuery(version: string | undefined): string {
  return [
    `filter @type = "REPORT" or type = "${JSON_REPORT_TYPE}"`,
    ...versionFilter(version),
    'fields @timestamp, @requestId, @logStream, @billedDuration, @memorySize',
    'fields record.requestId, record.metrics.billedDurationMs, record.metrics.memorySizeMB',
    'sort @timestamp desc',
    `limit ${MAX_REPORT_ROWS}`,
  ].join('\n| ');
}

/**
 * Runtime errors (the JSON error line of every runtime) and the reports of timeouts, which the
 * JSON log format marks only with a "timeout" status.
 */
function failedQuery(version: string | undefined): string {
  return [
    'fields @timestamp, @requestId, @logStream, @message',
    ...versionFilter(version),
    'filter @message like /Status: (error|timeout)|"errorType"|Task timed out|"status":"timeout"/',
    'sort @timestamp desc',
    `limit ${MAX_REPORT_ROWS}`,
  ].join('\n| ');
}

export interface InsightsWindow {
  startTime: number;
  endTime: number;
  /** A published version: only its log streams. */
  version?: string;
}

export interface ExpensiveInvocation {
  timestamp: string | null;
  requestId: string;
  logStreamName: string | null;
  billedDurationMs: number;
  memorySizeMb: number;
  billedGbSeconds: number;
}

export interface FailedInvocation {
  timestamp: string | null;
  requestId: string | null;
  logStreamName: string | null;
  message: string;
}

type ResultRow = Record<string, string>;

function toRow(fields: ResultField[]): ResultRow {
  return Object.fromEntries(fields.map(({ field = '', value = '' }) => [field, value]));
}

/** Logs Insights answers "2026-12-18 09:25:33.292" in UTC. */
function toIsoTimestamp(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(`${value.replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

async function runQuery(
  context: LambdaContext,
  functionName: string,
  window: InsightsWindow,
  queryString: string,
): Promise<ResultRow[]> {
  const { logGroup } = toFunctionConfiguration(await getConfiguration(context, functionName));
  const logs = context.logs();
  let queryId: string | undefined;
  try {
    ({ queryId } = await logs.send(
      new StartQueryCommand({
        logGroupName: logGroup,
        startTime: Math.floor(window.startTime / MS_PER_SECOND),
        endTime: Math.ceil(window.endTime / MS_PER_SECOND),
        queryString,
      }),
    ));
  } catch (error) {
    // The log group appears with the function's first invocation
    if (isAwsError(error, 'ResourceNotFoundException')) return [];
    throw error;
  }
  const deadline = Date.now() + QUERY_DEADLINE_MS;
  for (;;) {
    const { status, results = [] } = await logs.send(new GetQueryResultsCommand({ queryId }));
    if (status === 'Complete') return results.map(toRow);
    if (status !== 'Running' && status !== 'Scheduled') {
      throw apiError('QueryFailed', 500, `The Logs Insights query ended as ${status}.`);
    }
    if (Date.now() >= deadline) {
      await logs.send(new StopQueryCommand({ queryId })).catch(() => undefined);
      throw apiError('QueryTimeout', 500, 'The Logs Insights query took too long.');
    }
    await new Promise((resolve) => setTimeout(resolve, QUERY_POLL_INTERVAL_MS));
  }
}

/** The console's "Most expensive invocations in GB-seconds (memory assigned * billed duration)". */
export async function listMostExpensiveInvocations(
  context: LambdaContext,
  functionName: string,
  window: InsightsWindow,
): Promise<ExpensiveInvocation[]> {
  const rows = await runQuery(context, functionName, window, mostExpensiveQuery(window.version));
  return rows
    .map((row) => {
      const billedDurationMs = Number(
        row['@billedDuration'] ?? row['record.metrics.billedDurationMs'] ?? 0,
      );
      const memorySizeMb = row['@memorySize']
        ? Number(row['@memorySize']) / BYTES_PER_MB
        : Number(row['record.metrics.memorySizeMB'] ?? 0);
      const gbSeconds = ((billedDurationMs / MS_PER_SECOND) * memorySizeMb) / MB_PER_GB;
      return {
        timestamp: toIsoTimestamp(row['@timestamp']),
        requestId: row['@requestId'] ?? row['record.requestId'] ?? '',
        logStreamName: row['@logStream'] ?? null,
        billedDurationMs,
        memorySizeMb,
        billedGbSeconds: Number(gbSeconds.toFixed(GB_SECONDS_DECIMALS)),
      };
    })
    .sort((left, right) => right.billedGbSeconds - left.billedGbSeconds)
    .slice(0, TABLE_ROWS);
}

/** The console's "Failed invocations (execution errors, runtime exceptions, timeouts)". */
export async function listFailedInvocations(
  context: LambdaContext,
  functionName: string,
  window: InsightsWindow,
): Promise<FailedInvocation[]> {
  const rows = await runQuery(context, functionName, window, failedQuery(window.version));
  const seen = new Set<string>();
  const failures: FailedInvocation[] = [];
  for (const row of rows) {
    const message = (row['@message'] ?? '').trim();
    // Error lines of some runtimes carry the request ID only inside the message
    const requestId = row['@requestId'] || (REQUEST_ID_PATTERN.exec(message)?.[0] ?? null);
    if (requestId && seen.has(requestId)) continue;
    if (requestId) seen.add(requestId);
    failures.push({
      timestamp: toIsoTimestamp(row['@timestamp']),
      requestId,
      logStreamName: row['@logStream'] ?? null,
      message,
    });
    if (failures.length === TABLE_ROWS) break;
  }
  return failures;
}
