import {
  CreateEventBusCommand,
  DeleteEventBusCommand,
  DescribeEventBusCommand,
  type EventBus,
  ListEventBusesCommand,
  PutPermissionCommand,
  RemovePermissionCommand,
  UpdateEventBusCommand,
} from '@aws-sdk/client-eventbridge';
import { addQueuePolicyStatement, queueSendStatement } from '../../shared/resource-policy.js';
import type { TagsChange } from '../../shared/save-tags.js';
import { emptyToNull, getTags, PAGE_SIZE, recordToTags, setTags } from '../eventbridge-common.js';
import type { EventBridgeContext } from '../eventbridge-context.js';
import {
  type BusLogging,
  type BusLoggingInput,
  getBusLogging,
  removeBusLogDelivery,
  setBusLogDelivery,
  toLogConfig,
} from './bus-logging.js';

export const DEFAULT_EVENT_BUS_NAME = 'default';
const EVENTS_SERVICE_PRINCIPAL = 'events.amazonaws.com';

export interface EventBusSummary {
  name: string;
  arn: string;
  description: string | null;
  createdAt: string | null;
  isDefault: boolean;
}

export interface EventBusDetail extends EventBusSummary {
  policy: string | null;
  /** Null when AWS's own key encrypts the events. */
  kmsKeyIdentifier: string | null;
  deadLetterQueueArn: string | null;
  logging: BusLogging | null;
  modifiedAt: string | null;
  tags: Record<string, string>;
}

export interface EventBusSettings {
  description?: string;
  /** A key ARN, key ID or alias. */
  kmsKeyIdentifier?: string;
  deadLetterQueueArn?: string;
  logging?: BusLoggingInput;
}

export interface CreateEventBusInput extends EventBusSettings {
  name: string;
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
    kmsKeyIdentifier: emptyToNull(eventBus.KmsKeyIdentifier),
    deadLetterQueueArn: eventBus.DeadLetterConfig?.Arn ?? null,
    logging: await getBusLogging(context, summary.arn, eventBus.LogConfig),
    modifiedAt: eventBus.LastModifiedTime?.toISOString() ?? null,
    tags: await getTags(context, summary.arn),
  };
}

/** Events reach the queue only when its policy lets the bus send to it. */
async function grantDeadLetterAccess(
  context: EventBridgeContext,
  name: string,
  busArn: string,
  queueArn: string,
): Promise<void> {
  await addQueuePolicyStatement(
    context.sqs(),
    queueArn,
    queueSendStatement(`AWSEvents_${name}_dlq`, EVENTS_SERVICE_PRINCIPAL, queueArn, busArn),
  );
}

async function connectSettings(
  context: EventBridgeContext,
  name: string,
  busArn: string,
  { deadLetterQueueArn, logging }: EventBusSettings,
): Promise<void> {
  if (deadLetterQueueArn) await grantDeadLetterAccess(context, name, busArn, deadLetterQueueArn);
  await setBusLogDelivery(context, busArn, logging);
}

export async function createEventBus(
  context: EventBridgeContext,
  input: CreateEventBusInput,
): Promise<string> {
  const response = await context.eventbridge().send(
    new CreateEventBusCommand({
      Name: input.name,
      Description: input.description || undefined,
      KmsKeyIdentifier: input.kmsKeyIdentifier,
      DeadLetterConfig: input.deadLetterQueueArn ? { Arn: input.deadLetterQueueArn } : undefined,
      LogConfig: input.logging ? toLogConfig(input.logging) : undefined,
      Tags: input.tags ? recordToTags(input.tags) : undefined,
    }),
  );
  const arn = response.EventBusArn ?? '';
  if (input.deadLetterQueueArn || input.logging)
    await connectSettings(context, input.name, arn, input);
  return arn;
}

export async function updateEventBus(
  context: EventBridgeContext,
  name: string,
  settings: EventBusSettings,
): Promise<string> {
  // UpdateEventBus keeps what is left out, so a cleared setting is sent as an empty value
  const response = await context.eventbridge().send(
    new UpdateEventBusCommand({
      Name: name,
      Description: settings.description ?? '',
      KmsKeyIdentifier: settings.kmsKeyIdentifier ?? '',
      DeadLetterConfig: settings.deadLetterQueueArn ? { Arn: settings.deadLetterQueueArn } : {},
      LogConfig: toLogConfig(settings.logging),
    }),
  );
  const arn = response.Arn ?? '';
  await connectSettings(context, name, arn, settings);
  return arn;
}

export async function setEventBusPolicy(
  context: EventBridgeContext,
  name: string,
  policy: string,
): Promise<void> {
  await context
    .eventbridge()
    .send(new PutPermissionCommand({ EventBusName: name, Policy: policy }));
}

export async function deleteEventBusPolicy(
  context: EventBridgeContext,
  name: string,
): Promise<void> {
  await context
    .eventbridge()
    .send(new RemovePermissionCommand({ EventBusName: name, RemoveAllPermissions: true }));
}

export async function deleteEventBus(context: EventBridgeContext, name: string): Promise<void> {
  const accountId = await context.getAccountId();
  const busArn = `arn:aws:events:${context.region}:${accountId}:event-bus/${name}`;
  await context.eventbridge().send(new DeleteEventBusCommand({ Name: name }));
  await removeBusLogDelivery(context, busArn);
}

export async function setEventBusTags(
  context: EventBridgeContext,
  name: string,
  change: TagsChange,
): Promise<void> {
  const eventBus = await describeEventBus(context, name);
  await setTags(context, eventBus.Arn ?? '', change);
}
