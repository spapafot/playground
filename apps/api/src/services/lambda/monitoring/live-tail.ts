import { FilterLogEventsCommand } from '@aws-sdk/client-cloudwatch-logs';
import { toFunctionConfiguration } from '../functions/function-mappers.js';
import { getConfiguration, isAwsError } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

/** A poll returns the newest events up to this count, like a burst on the console's tail. */
const MAX_TAIL_EVENTS = 500;
const MAX_TAIL_PAGES = 10;

export interface TailedLogEvent {
  eventId: string;
  timestamp: string | null;
  logStreamName: string | null;
  message: string;
}

export interface LogEventsQuery {
  /** Epoch milliseconds; events at or after it are returned. */
  startTime: number;
  filterPattern?: string;
}

/**
 * The function's log events since a moment, oldest first. Live Tail polls this, because the
 * emulator's StartLiveTail sessions end at once without delivering events.
 */
export async function listLogEventsSince(
  context: LambdaContext,
  functionName: string,
  { startTime, filterPattern }: LogEventsQuery,
): Promise<{ logGroup: string; events: TailedLogEvent[] }> {
  const { logGroup } = toFunctionConfiguration(await getConfiguration(context, functionName));
  const events: TailedLogEvent[] = [];
  let nextToken: string | undefined;
  try {
    for (let page = 0; page < MAX_TAIL_PAGES; page += 1) {
      const response = await context.logs().send(
        new FilterLogEventsCommand({
          logGroupName: logGroup,
          startTime,
          filterPattern: filterPattern || undefined,
          nextToken,
        }),
      );
      for (const event of response.events ?? []) {
        events.push({
          eventId: event.eventId ?? `${event.logStreamName}/${event.timestamp}/${events.length}`,
          timestamp: event.timestamp === undefined ? null : new Date(event.timestamp).toISOString(),
          logStreamName: event.logStreamName ?? null,
          message: event.message ?? '',
        });
      }
      nextToken = response.nextToken;
      if (!nextToken) break;
    }
  } catch (error) {
    // The log group appears with the function's first invocation
    if (!isAwsError(error, 'ResourceNotFoundException')) throw error;
  }
  const sorted = events.sort((left, right) =>
    (left.timestamp ?? '').localeCompare(right.timestamp ?? ''),
  );
  return { logGroup, events: sorted.slice(-MAX_TAIL_EVENTS) };
}
