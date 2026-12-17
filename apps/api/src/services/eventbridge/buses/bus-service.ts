import {
  CreateEventBusCommand,
  DeleteEventBusCommand,
  DescribeEventBusCommand,
  type EventBus,
  ListEventBusesCommand,
} from '@aws-sdk/client-eventbridge';
import { emptyToNull, getTags, PAGE_SIZE, recordToTags, setTags } from '../eventbridge-common.js';
import type { EventBridgeContext } from '../eventbridge-context.js';

export const DEFAULT_EVENT_BUS_NAME = 'default';

export interface EventBusSummary {
  name: string;
  arn: string;
  description: string | null;
  createdAt: string | null;
  isDefault: boolean;
}

export interface EventBusDetail extends EventBusSummary {
  policy: string | null;
  tags: Record<string, string>;
}

export interface CreateEventBusInput {
  name: string;
  description?: string;
  tags?: Record<string, string>;
}

export function isDefaultEventBus(name: string): boolean {
  return name === DEFAULT_EVENT_BUS_NAME;
}

export function toEventBusSummary(eventBus: EventBus): EventBusSummary {
  const name = eventBus.Name ?? '';
  return {
    name,
    arn: eventBus.Arn ?? '',
    description: emptyToNull(eventBus.Description),
    createdAt: eventBus.CreationTime?.toISOString() ?? null,
    isDefault: isDefaultEventBus(name),
  };
}

// The EventBridge SDK ships no paginators, so every listing follows NextToken by hand
export async function listEventBuses(context: EventBridgeContext): Promise<EventBusSummary[]> {
  const eventBuses: EventBusSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .eventbridge()
      .send(new ListEventBusesCommand({ Limit: PAGE_SIZE, NextToken: nextToken }));
    eventBuses.push(...(page.EventBuses ?? []).map(toEventBusSummary));
    nextToken = page.NextToken;
  } while (nextToken);
  return eventBuses;
}

async function describeEventBus(context: EventBridgeContext, name: string) {
  return context.eventbridge().send(new DescribeEventBusCommand({ Name: name }));
}

export async function getEventBus(
  context: EventBridgeContext,
  name: string,
): Promise<EventBusDetail> {
  const eventBus = await describeEventBus(context, name);
  const summary = toEventBusSummary(eventBus);
  return {
    ...summary,
    policy: emptyToNull(eventBus.Policy),
    tags: await getTags(context, summary.arn),
  };
}

export async function createEventBus(
  context: EventBridgeContext,
  input: CreateEventBusInput,
): Promise<string> {
  const response = await context.eventbridge().send(
    new CreateEventBusCommand({
      Name: input.name,
      Description: input.description || undefined,
      Tags: input.tags ? recordToTags(input.tags) : undefined,
    }),
  );
  return response.EventBusArn ?? '';
}

export async function deleteEventBus(context: EventBridgeContext, name: string): Promise<void> {
  await context.eventbridge().send(new DeleteEventBusCommand({ Name: name }));
}

export async function setEventBusTags(
  context: EventBridgeContext,
  name: string,
  tags: Record<string, string>,
): Promise<void> {
  const eventBus = await describeEventBus(context, name);
  await setTags(context, eventBus.Arn ?? '', tags);
}
