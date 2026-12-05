import { type Event, paginateDescribeEvents } from '@aws-sdk/client-rds';
import type { RdsContext } from '../rds-context.js';
import { toIsoString } from '../shared/rds-dtos.js';
import {
  isSubscriptionSourceType,
  listResourceIds,
  OPERATIONS_MAX_RECORDS,
  type SubscriptionSourceType,
} from './sources-service.js';

// The console's Events page and the dashboard's "Recent events" show the past 24 hours
export const RECENT_EVENTS_MINUTES = 24 * 60;

export interface OperationsEventDto {
  date: string | null;
  message: string;
  categories: string[];
  sourceId: string | null;
  sourceType: string | null;
  /** Whether the source still exists, so the page can link to it. */
  sourceExists: boolean;
}

/** Every source's events of the last 24 hours, as the emulator answers them (oldest first). */
export async function describeRecentEvents(context: RdsContext): Promise<Event[]> {
  const events: Event[] = [];
  const pages = paginateDescribeEvents(
    { client: context.rds() },
    { Duration: RECENT_EVENTS_MINUTES, MaxRecords: OPERATIONS_MAX_RECORDS },
  );
  for await (const page of pages) events.push(...(page.Events ?? []));
  return events;
}

export function toOperationsEventDto(event: Event, sourceExists: boolean): OperationsEventDto {
  return {
    date: toIsoString(event.Date),
    message: event.Message ?? '',
    categories: event.EventCategories ?? [],
    sourceId: event.SourceIdentifier ?? null,
    sourceType: event.SourceType ?? null,
    sourceExists,
  };
}

/**
 * The last 24 hours of events, newest first. Each says whether its source still exists: a
 * deleted database keeps its events, and its page would answer 404.
 */
export async function listRecentEvents(context: RdsContext): Promise<OperationsEventDto[]> {
  const events = await describeRecentEvents(context);
  const sourceTypes = new Set<SubscriptionSourceType>();
  for (const event of events) {
    if (isSubscriptionSourceType(event.SourceType)) sourceTypes.add(event.SourceType);
  }
  const existingIds = new Map<string, Set<string>>();
  await Promise.all(
    [...sourceTypes].map(async (sourceType) => {
      existingIds.set(sourceType, new Set(await listResourceIds(context, sourceType)));
    }),
  );
  return events
    .map((event) =>
      toOperationsEventDto(
        event,
        existingIds.get(event.SourceType ?? '')?.has(event.SourceIdentifier ?? '') ?? false,
      ),
    )
    .sort((left, right) => (right.date ?? '').localeCompare(left.date ?? ''));
}
