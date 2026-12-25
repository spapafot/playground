import { isDeepStrictEqual } from 'node:util';
import {
  CreateEventBusCommand,
  DeleteEventBusCommand,
  DescribeEventBusCommand,
  type EventBus,
  ListEventBusesCommand,
  PutPermissionCommand,
  RemovePermissionCommand,
  UpdateEventBusCommand,
  type UpdateEventBusCommandInput,
} from '@aws-sdk/client-eventbridge';
import { assertLoadedPolicy } from '../../shared/loaded-state.js';
import { assertSameSwitch, mergeEdit } from '../../shared/merge-edit.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { addQueuePolicyStatement, queueSendStatement } from '../../shared/resource-policy.js';
import type { TagsChange } from '../../shared/save-tags.js';
import { withRollback } from '../../shared/with-rollback.js';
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
  if (input.deadLetterQueueArn) {
    await grantDeadLetterAccess(context, input.name, arn, input.deadLetterQueueArn);
  }
  if (input.logging) {
    // The bus stays when its logs can't be connected
    await withRollback((onFailure) => setBusLogDelivery(context, arn, input.logging, onFailure));
  }
  return arn;
}

type SettingName = keyof EventBusSettings;
const SETTING_NAMES: readonly SettingName[] = [
  'description',
  'kmsKeyIdentifier',
  'deadLetterQueueArn',
  'logging',
];

/** UpdateEventBus keeps what is left out, so a cleared setting is sent as an empty value. */
function toUpdateInput(
  name: string,
  settings: EventBusSettings,
  changed: ReadonlySet<SettingName>,
): UpdateEventBusCommandInput {
  const { description, kmsKeyIdentifier, deadLetterQueueArn, logging } = settings;
  return {
    Name: name,
    ...(changed.has('description') && { Description: description ?? '' }),
    ...(changed.has('kmsKeyIdentifier') && { KmsKeyIdentifier: kmsKeyIdentifier ?? '' }),
    ...(changed.has('deadLetterQueueArn') && {
      DeadLetterConfig: deadLetterQueueArn ? { Arn: deadLetterQueueArn } : {},
    }),
    ...(changed.has('logging') && { LogConfig: toLogConfig(logging) }),
  };
}

/** Saves what changed since `loaded`. When a step fails, the bus is as it was before. */
export async function updateEventBus(
  context: EventBridgeContext,
  name: string,
  edited: EventBusSettings,
  loaded?: EventBusSettings,
): Promise<string> {
  const eventBus = await describeEventBus(context, name);
  const arn = eventBus.Arn ?? '';
  const logging = await getBusLogging(context, arn, eventBus.LogConfig);
  const current: EventBusSettings = {
    description: eventBus.Description || undefined,
    kmsKeyIdentifier: eventBus.KmsKeyIdentifier || undefined,
    deadLetterQueueArn: eventBus.DeadLetterConfig?.Arn,
    logging: logging ? { ...logging, logGroupName: logging.logGroupName ?? undefined } : undefined,
  };
  const edit = { current, edited, loaded };
  assertSameSwitch(`The logs of ${name}`, edit, 'logging');
  const settings = mergeEdit(`The event bus ${name}`, edit, { nested: ['logging'] });
  const changed = new Set(
    SETTING_NAMES.filter((setting) => !isDeepStrictEqual(settings[setting], current[setting])),
  );
  if (changed.size === 0) return arn;

  return withReportedRollback('A part of the changes stays.', async (onFailure) => {
    const update = (values: EventBusSettings) =>
      context.eventbridge().send(new UpdateEventBusCommand(toUpdateInput(name, values, changed)));
    await update(settings);
    onFailure(() => update(current), 'The new settings of the event bus are saved.');
    if (changed.has('logging')) {
      await setBusLogDelivery(context, arn, settings.logging, (undo) =>
        onFailure(undo, 'The delivery of its logs changed.'),
      );
    }
    if (changed.has('deadLetterQueueArn') && settings.deadLetterQueueArn) {
      await grantDeadLetterAccess(context, name, arn, settings.deadLetterQueueArn);
    }
    return arn;
  });
}

/** `loaded` is the text of the policy that was opened, null for no policy. */
async function assertLoadedBusPolicy(
  context: EventBridgeContext,
  name: string,
  loaded: string | null | undefined,
): Promise<void> {
  if (loaded === undefined) return;
  const { Policy } = await describeEventBus(context, name);
  assertLoadedPolicy(`The policy of ${name}`, loaded, emptyToNull(Policy));
}

/** PutPermission with a policy replaces all of it. */
export async function setEventBusPolicy(
  context: EventBridgeContext,
  name: string,
  policy: string,
  loaded?: string | null,
): Promise<void> {
  await assertLoadedBusPolicy(context, name, loaded);
  await context
    .eventbridge()
    .send(new PutPermissionCommand({ EventBusName: name, Policy: policy }));
}

export async function deleteEventBusPolicy(
  context: EventBridgeContext,
  name: string,
  loaded?: string | null,
): Promise<void> {
  await assertLoadedBusPolicy(context, name, loaded);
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
