import {
  type Event,
  type FilterRule,
  GetBucketNotificationConfigurationCommand,
  type NotificationConfiguration,
  type NotificationConfigurationFilter,
  PutBucketNotificationConfigurationCommand,
} from '@aws-sdk/client-s3';
import type { S3Context } from '../s3-context.js';
import { saveNamed } from '../s3-named-items.js';
import { allowS3Delivery } from './destination-access.js';
import {
  destinationTypeFromArn,
  type DestinationType,
  type EventNotificationInput,
} from './notification-schemas.js';

export interface EventNotification {
  name: string;
  events: string[];
  prefix: string;
  suffix: string;
  destinationType: DestinationType;
  destinationArn: string;
}

export interface BucketNotifications {
  /** Whether every event also goes to the default EventBridge bus. */
  eventBridgeEnabled: boolean;
  eventNotifications: EventNotification[];
}

interface SdkNotification {
  Id?: string | undefined;
  Events: Event[] | undefined;
  Filter?: NotificationConfigurationFilter | undefined;
}

function filterValue(filter: NotificationConfigurationFilter | undefined, name: string): string {
  const rules: FilterRule[] = filter?.Key?.FilterRules ?? [];
  // The emulator and AWS answer with a capital letter, whatever was sent
  return rules.find((rule) => rule.Name?.toLowerCase() === name)?.Value ?? '';
}

function toEventNotification(
  notification: SdkNotification,
  destinationType: DestinationType,
  destinationArn: string | undefined,
): EventNotification {
  return {
    name: notification.Id ?? '',
    events: notification.Events ?? [],
    prefix: filterValue(notification.Filter, 'prefix'),
    suffix: filterValue(notification.Filter, 'suffix'),
    destinationType,
    destinationArn: destinationArn ?? '',
  };
}

function toSdkNotification(notification: EventNotification) {
  const filterRules: FilterRule[] = [];
  if (notification.prefix) filterRules.push({ Name: 'prefix', Value: notification.prefix });
  if (notification.suffix) filterRules.push({ Name: 'suffix', Value: notification.suffix });
  return {
    Id: notification.name,
    Events: notification.events as Event[],
    Filter: filterRules.length > 0 ? { Key: { FilterRules: filterRules } } : undefined,
  };
}

function toSdkConfiguration(notifications: BucketNotifications): NotificationConfiguration {
  const ofType = (type: DestinationType) =>
    notifications.eventNotifications.filter((entry) => entry.destinationType === type);
  return {
    EventBridgeConfiguration: notifications.eventBridgeEnabled ? {} : undefined,
    LambdaFunctionConfigurations: ofType('lambda').map((entry) => ({
      ...toSdkNotification(entry),
      LambdaFunctionArn: entry.destinationArn,
    })),
    TopicConfigurations: ofType('sns').map((entry) => ({
      ...toSdkNotification(entry),
      TopicArn: entry.destinationArn,
    })),
    QueueConfigurations: ofType('sqs').map((entry) => ({
      ...toSdkNotification(entry),
      QueueArn: entry.destinationArn,
    })),
  };
}

export async function getBucketNotifications(
  context: S3Context,
  bucket: string,
): Promise<BucketNotifications> {
  const response = await context
    .s3()
    .send(new GetBucketNotificationConfigurationCommand({ Bucket: bucket }));
  return {
    eventBridgeEnabled: response.EventBridgeConfiguration !== undefined,
    eventNotifications: [
      ...(response.LambdaFunctionConfigurations ?? []).map((entry) =>
        toEventNotification(entry, 'lambda', entry.LambdaFunctionArn),
      ),
      ...(response.TopicConfigurations ?? []).map((entry) =>
        toEventNotification(entry, 'sns', entry.TopicArn),
      ),
      ...(response.QueueConfigurations ?? []).map((entry) =>
        toEventNotification(entry, 'sqs', entry.QueueArn),
      ),
    ].sort((first, second) => first.name.localeCompare(second.name)),
  };
}

/** S3 stores one document per bucket, so every change reads it and writes it back whole. */
async function putBucketNotifications(
  context: S3Context,
  bucket: string,
  notifications: BucketNotifications,
): Promise<void> {
  await context.s3().send(
    new PutBucketNotificationConfigurationCommand({
      Bucket: bucket,
      NotificationConfiguration: toSdkConfiguration(notifications),
    }),
  );
}

export async function setEventBridgeEnabled(
  context: S3Context,
  bucket: string,
  enabled: boolean,
): Promise<void> {
  const current = await getBucketNotifications(context, bucket);
  await putBucketNotifications(context, bucket, { ...current, eventBridgeEnabled: enabled });
}

/**
 * Adds a notification, or replaces the one named previousName. S3 checks that it may deliver to
 * the destination, so the destination's policy is extended first, as the console does for
 * Lambda functions, and put back when S3 still refuses the notification.
 */
export async function saveEventNotification(
  context: S3Context,
  bucket: string,
  input: EventNotificationInput,
  previousName: string | null,
  loaded?: EventNotification | null,
): Promise<void> {
  const current = await getBucketNotifications(context, bucket);
  const destinationType = destinationTypeFromArn(input.destinationArn);
  const saved: EventNotification = { ...input, destinationType };
  const eventNotifications = saveNamed({
    items: current.eventNotifications,
    getName: (entry) => entry.name,
    toSaved: () => saved,
    previousName,
    itemLabel: 'event notification',
    toState: (entry) => entry,
    loaded,
  });
  const undoDelivery = await allowS3Delivery(context, bucket, saved);
  try {
    await putBucketNotifications(context, bucket, { ...current, eventNotifications });
  } catch (error) {
    await undoDelivery();
    throw error;
  }
}

export async function deleteEventNotifications(
  context: S3Context,
  bucket: string,
  names: string[],
): Promise<void> {
  const current = await getBucketNotifications(context, bucket);
  await putBucketNotifications(context, bucket, {
    ...current,
    eventNotifications: current.eventNotifications.filter((entry) => !names.includes(entry.name)),
  });
}
