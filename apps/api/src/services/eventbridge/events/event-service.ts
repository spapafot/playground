import { randomUUID } from 'node:crypto';
import {
  PutEventsCommand,
  type PutEventsResultEntry,
  TestEventPatternCommand,
} from '@aws-sdk/client-eventbridge';
import type { EventBridgeContext } from '../eventbridge-context.js';

const SAMPLE_EVENT_VERSION = '0';
const SAMPLE_EVENT_SOURCE = 'my.application';
const SAMPLE_EVENT_DETAIL_TYPE = 'MyDetailType';

export interface EventEntryInput {
  eventBusName: string;
  source: string;
  detailType: string;
  /** JSON text of the event detail. */
  detail: string;
  resources?: string[];
}

export interface EventEntryResult {
  eventId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface PutEventsResult {
  failedEntryCount: number;
  entries: EventEntryResult[];
}

export interface SampleEventDefaults {
  id: string;
  account: string;
  region: string;
  time: string;
}

/**
 * TestEventPattern rejects events without the full envelope, so the fields the sample leaves
 * out are filled in, as the console does with its sample events.
 */
export function buildSampleEvent(
  partialEvent: Record<string, unknown>,
  defaults: SampleEventDefaults,
): Record<string, unknown> {
  return {
    version: SAMPLE_EVENT_VERSION,
    id: defaults.id,
    'detail-type': SAMPLE_EVENT_DETAIL_TYPE,
    source: SAMPLE_EVENT_SOURCE,
    account: defaults.account,
    time: defaults.time,
    region: defaults.region,
    resources: [],
    detail: {},
    ...partialEvent,
  };
}

function toEventEntryResult(entry: PutEventsResultEntry): EventEntryResult {
  return {
    eventId: entry.EventId ?? null,
    errorCode: entry.ErrorCode ?? null,
    errorMessage: entry.ErrorMessage ?? null,
  };
}

export async function putEvents(
  context: EventBridgeContext,
  entries: EventEntryInput[],
): Promise<PutEventsResult> {
  const response = await context.eventbridge().send(
    new PutEventsCommand({
      Entries: entries.map((entry) => ({
        EventBusName: entry.eventBusName,
        Source: entry.source,
        DetailType: entry.detailType,
        Detail: entry.detail,
        Resources: entry.resources && entry.resources.length > 0 ? entry.resources : undefined,
      })),
    }),
  );
  return {
    failedEntryCount: response.FailedEntryCount ?? 0,
    entries: (response.Entries ?? []).map(toEventEntryResult),
  };
}

export async function testEventPattern(
  context: EventBridgeContext,
  eventPattern: string,
  partialEvent: Record<string, unknown>,
): Promise<boolean> {
  const event = buildSampleEvent(partialEvent, {
    id: randomUUID(),
    account: await context.getAccountId(),
    region: context.region,
    time: new Date().toISOString(),
  });
  const response = await context
    .eventbridge()
    .send(
      new TestEventPatternCommand({ EventPattern: eventPattern, Event: JSON.stringify(event) }),
    );
  return response.Result ?? false;
}
