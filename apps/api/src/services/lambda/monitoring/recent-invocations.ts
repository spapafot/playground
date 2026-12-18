import { FilterLogEventsCommand, type FilteredLogEvent } from '@aws-sdk/client-cloudwatch-logs';
import { toFunctionConfiguration } from '../functions/function-mappers.js';
import { JSON_REPORT_TYPE, parseReportLine } from '../invocations/invocation-report.js';
import { getConfiguration, isAwsError } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

/** How many recent invocations the Monitor tab lists, like the console's log widget. */
const MAX_RECENT_INVOCATIONS = 50;

const MAX_REPORT_PAGES = 10;

/** Either term matches: the Text log format's REPORT line or the JSON format's record. */
const REPORT_FILTER_PATTERN = `?"REPORT RequestId" ?"${JSON_REPORT_TYPE}"`;

export interface RecentInvocation {
  timestamp: string | null;
  logStreamName: string | null;
  requestId: string;
  durationMs: number | null;
  billedDurationMs: number | null;
  memorySizeMb: number | null;
  maxMemoryUsedMb: number | null;
}

export function toRecentInvocation(event: FilteredLogEvent): RecentInvocation | null {
  const report = event.message ? parseReportLine(event.message) : null;
  if (!report) return null;
  return {
    timestamp: event.timestamp === undefined ? null : new Date(event.timestamp).toISOString(),
    logStreamName: event.logStreamName ?? null,
    requestId: report.requestId,
    durationMs: report.durationMs,
    billedDurationMs: report.billedDurationMs,
    memorySizeMb: report.memorySizeMb,
    maxMemoryUsedMb: report.maxMemoryUsedMb,
  };
}

/** A version's invocations write to streams named "<date>/[<version>]<id>". */
export function versionStreamMarker(version: string): string {
  return `[${version}]`;
}

/**
 * Recent invocations, newest first, from the reports in the function's log group; with a
 * version, only the invocations of that version (aliases included, since they run a version).
 */
export async function listRecentInvocations(
  context: LambdaContext,
  functionName: string,
  version?: string,
): Promise<RecentInvocation[]> {
  const marker = version ? versionStreamMarker(version) : null;
  const { logGroup } = toFunctionConfiguration(await getConfiguration(context, functionName));
  const invocations: RecentInvocation[] = [];
  let nextToken: string | undefined;
  try {
    for (let page = 0; page < MAX_REPORT_PAGES; page += 1) {
      const response = await context.logs().send(
        new FilterLogEventsCommand({
          logGroupName: logGroup,
          filterPattern: REPORT_FILTER_PATTERN,
          nextToken,
        }),
      );
      for (const event of response.events ?? []) {
        const invocation = toRecentInvocation(event);
        if (invocation && (!marker || invocation.logStreamName?.includes(marker))) {
          invocations.push(invocation);
        }
      }
      nextToken = response.nextToken;
      if (!nextToken || (response.events ?? []).length === 0) break;
    }
  } catch (error) {
    // No log group yet: the function has not run, or its role cannot write logs
    if (!isAwsError(error, 'ResourceNotFoundException')) throw error;
  }
  return invocations
    .sort((left, right) => (right.timestamp ?? '').localeCompare(left.timestamp ?? ''))
    .slice(0, MAX_RECENT_INVOCATIONS);
}
