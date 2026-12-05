import {
  AddSourceIdentifierToSubscriptionCommand,
  CreateEventSubscriptionCommand,
  DeleteEventSubscriptionCommand,
  DescribeEventCategoriesCommand,
  DescribeEventSubscriptionsCommand,
  type EventSubscription,
  ModifyEventSubscriptionCommand,
  paginateDescribeEventSubscriptions,
  RemoveSourceIdentifierFromSubscriptionCommand,
} from '@aws-sdk/client-rds';
import { paginateListTopics } from '@aws-sdk/client-sns';
import type { RdsContext } from '../rds-context.js';
import {
  isSubscriptionSourceType,
  OPERATIONS_MAX_RECORDS,
  SUBSCRIPTION_SOURCE_TYPES,
  type SubscriptionSourceType,
} from './sources-service.js';

export interface EventSubscriptionDto {
  name: string;
  arn: string;
  snsTopicArn: string;
  status: string;
  /** Null for a subscription to every source type. */
  sourceType: string | null;
  /** Empty for every source of the type. */
  sourceIds: string[];
  /** Empty for every category. */
  eventCategories: string[];
  enabled: boolean;
  createdTime: string | null;
}

/** What the create and edit forms send; empty lists mean "all". */
export interface EventSubscriptionInput {
  snsTopicArn: string;
  sourceType: SubscriptionSourceType;
  sourceIds: string[];
  eventCategories: string[];
  enabled: boolean;
}

export interface NewEventSubscriptionInput extends EventSubscriptionInput {
  name: string;
}

export interface SnsTopicDto {
  arn: string;
  name: string;
}

export interface SourceTypeDto {
  sourceType: SubscriptionSourceType;
  categories: string[];
}

// The emulator answers SubscriptionCreationTime as a string in UTC without a zone,
// "2026-11-21 07:30:28.074"
const UTC_WITHOUT_ZONE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/;

export function toCreationTime(value: string | undefined): string | null {
  if (!value) return null;
  const isoText = UTC_WITHOUT_ZONE.test(value) ? `${value.replace(' ', 'T')}Z` : value;
  const date = new Date(isoText);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function toEventSubscriptionDto(subscription: EventSubscription): EventSubscriptionDto {
  return {
    name: subscription.CustSubscriptionId ?? '',
    arn: subscription.EventSubscriptionArn ?? '',
    snsTopicArn: subscription.SnsTopicArn ?? '',
    status: subscription.Status ?? 'unknown',
    sourceType: subscription.SourceType ?? null,
    sourceIds: subscription.SourceIdsList ?? [],
    eventCategories: subscription.EventCategoriesList ?? [],
    enabled: subscription.Enabled ?? false,
    createdTime: toCreationTime(subscription.SubscriptionCreationTime),
  };
}

export async function listEventSubscriptions(context: RdsContext): Promise<EventSubscriptionDto[]> {
  const subscriptions: EventSubscriptionDto[] = [];
  const pages = paginateDescribeEventSubscriptions(
    { client: context.rds() },
    { MaxRecords: OPERATIONS_MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const subscription of page.EventSubscriptionsList ?? []) {
      subscriptions.push(toEventSubscriptionDto(subscription));
    }
  }
  return subscriptions;
}

/** Throws SubscriptionNotFoundFault (404) for a missing subscription. */
export async function getEventSubscription(
  context: RdsContext,
  name: string,
): Promise<EventSubscriptionDto> {
  const result = await context
    .rds()
    .send(new DescribeEventSubscriptionsCommand({ SubscriptionName: name }));
  const subscription = result.EventSubscriptionsList?.[0];
  if (!subscription) {
    throw Object.assign(new Error(`Event Subscription ${name} not found.`), {
      name: 'SubscriptionNotFoundFault',
      $metadata: { httpStatusCode: 404 },
    });
  }
  return toEventSubscriptionDto(subscription);
}

function listOrUndefined(values: string[]): string[] | undefined {
  return values.length > 0 ? values : undefined;
}

export async function createEventSubscription(
  context: RdsContext,
  input: NewEventSubscriptionInput,
): Promise<EventSubscriptionDto> {
  const result = await context.rds().send(
    new CreateEventSubscriptionCommand({
      SubscriptionName: input.name,
      SnsTopicArn: input.snsTopicArn,
      SourceType: input.sourceType,
      SourceIds: listOrUndefined(input.sourceIds),
      EventCategories: listOrUndefined(input.eventCategories),
      Enabled: input.enabled,
    }),
  );
  if (!result.EventSubscription) return getEventSubscription(context, input.name);
  return toEventSubscriptionDto(result.EventSubscription);
}

/**
 * Makes the subscription match the form. ModifyEventSubscription always gets the source type:
 * the emulator refuses categories without one. It keeps the source ids across a source type
 * change, so the ids that are gone are removed after it and the new ones added last (an id is
 * checked against the subscription's current source type).
 */
export async function modifyEventSubscription(
  context: RdsContext,
  name: string,
  input: EventSubscriptionInput,
): Promise<EventSubscriptionDto> {
  const current = await getEventSubscription(context, name);
  await context.rds().send(
    new ModifyEventSubscriptionCommand({
      SubscriptionName: name,
      SnsTopicArn: input.snsTopicArn,
      SourceType: input.sourceType,
      // An empty list subscribes to every category of the source type
      EventCategories: input.eventCategories,
      Enabled: input.enabled,
    }),
  );
  const wanted = new Set(input.sourceIds);
  const sourceTypeChanged = current.sourceType !== input.sourceType;
  for (const sourceId of current.sourceIds) {
    if (sourceTypeChanged || !wanted.has(sourceId)) {
      await context.rds().send(
        new RemoveSourceIdentifierFromSubscriptionCommand({
          SubscriptionName: name,
          SourceIdentifier: sourceId,
        }),
      );
    }
  }
  const kept = sourceTypeChanged ? new Set<string>() : new Set(current.sourceIds);
  for (const sourceId of input.sourceIds) {
    if (!kept.has(sourceId)) {
      await context.rds().send(
        new AddSourceIdentifierToSubscriptionCommand({
          SubscriptionName: name,
          SourceIdentifier: sourceId,
        }),
      );
    }
  }
  return getEventSubscription(context, name);
}

export async function deleteEventSubscription(context: RdsContext, name: string): Promise<void> {
  await context.rds().send(new DeleteEventSubscriptionCommand({ SubscriptionName: name }));
}

/** Every SNS topic, by name. */
export async function listSnsTopics(context: RdsContext): Promise<SnsTopicDto[]> {
  const topics: SnsTopicDto[] = [];
  for await (const page of paginateListTopics({ client: context.sns() }, {})) {
    for (const topic of page.Topics ?? []) {
      const arn = topic.TopicArn ?? '';
      if (arn) topics.push({ arn, name: arn.slice(arn.lastIndexOf(':') + 1) });
    }
  }
  return topics.sort((left, right) => left.name.localeCompare(right.name));
}

/** The offered source types with their event categories, in the form's order. */
export async function listSourceTypes(context: RdsContext): Promise<SourceTypeDto[]> {
  const result = await context.rds().send(new DescribeEventCategoriesCommand({}));
  const categoriesByType = new Map<SubscriptionSourceType, string[]>();
  for (const entry of result.EventCategoriesMapList ?? []) {
    if (isSubscriptionSourceType(entry.SourceType)) {
      categoriesByType.set(entry.SourceType, entry.EventCategories ?? []);
    }
  }
  return SUBSCRIPTION_SOURCE_TYPES.filter((sourceType) => categoriesByType.has(sourceType)).map(
    (sourceType) => ({ sourceType, categories: categoriesByType.get(sourceType) ?? [] }),
  );
}
