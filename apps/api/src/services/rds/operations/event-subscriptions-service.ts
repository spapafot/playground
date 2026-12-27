import { isDeepStrictEqual } from 'node:util';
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
import {
  applyListEdit,
  assertLoadedState,
  changedSinceOpenedError,
} from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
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

/** What an event subscription listens to. An empty list stands for all of them. */
interface SubscriptionSelection {
  sourceType: string | null;
  sourceIds: string[];
  eventCategories: string[];
}

/** Only the settings that the user changed. A new source type brings its sources and categories. */
export interface ModifyEventSubscriptionInput extends Partial<EventSubscriptionInput> {
  /** What the form was opened with. */
  loaded?: SubscriptionSelection;
}

type SubscriptionSettings = SubscriptionSelection &
  Pick<EventSubscriptionInput, 'snsTopicArn' | 'enabled'>;

function sortedSelection({ sourceType, sourceIds, eventCategories }: SubscriptionSelection) {
  return {
    sourceType,
    sourceIds: [...sourceIds].sort(),
    eventCategories: [...eventCategories].sort(),
  };
}

/**
 * The user's change of a list on top of the current one. Refused when one of the two changes
 * switched between all entries and some, which are not to be mixed.
 */
function editSelection(
  subject: string,
  current: string[],
  loaded: string[] | undefined,
  desired: string[] | undefined,
): string[] {
  if (!desired) return current;
  if (!loaded || isDeepStrictEqual([...current].sort(), [...loaded].sort())) return desired;
  const edited = applyListEdit(current, loaded, desired);
  const isAll = (list: string[]) => list.length === 0;
  if ([current, desired, edited].some((list) => isAll(list) !== isAll(loaded))) {
    throw changedSinceOpenedError(subject);
  }
  return edited;
}

function mergeSubscription(
  current: EventSubscriptionDto,
  { loaded, ...edited }: ModifyEventSubscriptionInput,
): SubscriptionSettings {
  const settings = {
    snsTopicArn: edited.snsTopicArn ?? current.snsTopicArn,
    enabled: edited.enabled ?? current.enabled,
  };
  const subject = `What event subscription ${current.name} listens to`;
  if (edited.sourceType && edited.sourceType !== current.sourceType) {
    assertLoadedState(subject, loaded && sortedSelection(loaded), sortedSelection(current));
    return {
      ...settings,
      sourceType: edited.sourceType,
      sourceIds: edited.sourceIds ?? [],
      eventCategories: edited.eventCategories ?? [],
    };
  }
  // The chosen sources and categories belong to the source type that the form showed
  if (edited.sourceIds || edited.eventCategories) {
    assertLoadedState(subject, loaded?.sourceType, current.sourceType);
  }
  return {
    ...settings,
    sourceType: current.sourceType,
    sourceIds: editSelection(subject, current.sourceIds, loaded?.sourceIds, edited.sourceIds),
    eventCategories: editSelection(
      subject,
      current.eventCategories,
      loaded?.eventCategories,
      edited.eventCategories,
    ),
  };
}

/**
 * Makes the subscription match the settings. ModifyEventSubscription always gets the source type:
 * the emulator refuses categories without one. It keeps the source ids across a source type
 * change, so the ids that are gone are removed after it and the new ones added last (an id is
 * checked against the subscription's current source type).
 */
async function applySubscription(
  context: RdsContext,
  name: string,
  settings: SubscriptionSettings,
): Promise<void> {
  const current = await getEventSubscription(context, name);
  await context.rds().send(
    new ModifyEventSubscriptionCommand({
      SubscriptionName: name,
      SnsTopicArn: settings.snsTopicArn,
      SourceType: settings.sourceType ?? undefined,
      // An empty list subscribes to every category of the source type
      EventCategories: settings.sourceType ? settings.eventCategories : undefined,
      Enabled: settings.enabled,
    }),
  );
  const wanted = new Set(settings.sourceIds);
  const sourceTypeChanged = current.sourceType !== settings.sourceType;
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
  for (const sourceId of settings.sourceIds) {
    if (!kept.has(sourceId)) {
      await context.rds().send(
        new AddSourceIdentifierToSubscriptionCommand({
          SubscriptionName: name,
          SourceIdentifier: sourceId,
        }),
      );
    }
  }
}

/** Saves the user's changes. When one of the calls fails, the subscription is put back. */
export async function modifyEventSubscription(
  context: RdsContext,
  name: string,
  input: ModifyEventSubscriptionInput,
): Promise<EventSubscriptionDto> {
  const current = await getEventSubscription(context, name);
  const settings = mergeSubscription(current, input);
  await withReportedRollback(
    `A part of the change of event subscription ${name} stays.`,
    async (onFailure) => {
      onFailure(() => applySubscription(context, name, current));
      await applySubscription(context, name, settings);
    },
  );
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
