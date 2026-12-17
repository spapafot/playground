import {
  type Event,
  type FilterRule,
  GetBucketNotificationConfigurationCommand,
  type NotificationConfiguration,
  type NotificationConfigurationFilter,
  PutBucketNotificationConfigurationCommand,
} from '@aws-sdk/client-s3';
import type { S3Context } from '../s3-context.js';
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

function notFoundError(name: string): Error {
  return Object.assign(new Error(`The event notification ${name} does not exist.`), {
    name: 'NoSuchNotification',
    $metadata: { httpStatusCode: 404 },
  });
}

function nameTakenError(name: string): Error {
  return Object.assign(new Error(`An event notification named ${name} already exists.`), {
    name: 'NotificationAlreadyExists',
    $metadata: { httpStatusCode: 409 },
  });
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
 * Lambda functions.
 */
export async function saveEventNotification(
  context: S3Context,
  bucket: string,
  input: EventNotificationInput,
  previousName: string | null,
): Promise<void> {
  const current = await getBucketNotifications(context, bucket);
  const names = current.eventNotifications.map((entry) => entry.name);
  if (previousName !== null && !names.includes(previousName)) throw notFoundError(previousName);
  if (input.name !== previousName && names.includes(input.name)) throw nameTakenError(input.name);

  const destinationType = destinationTypeFromArn(input.destinationArn);
  const saved: EventNotification = { ...input, destinationType };
  await allowS3Delivery(context, bucket, saved);
  const others = current.eventNotifications.filter((entry) => entry.name !== previousName);
  await putBucketNotifications(context, bucket, {
    ...current,
    eventNotifications: [...others, saved],
  });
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
