import { randomUUID } from 'node:crypto';
import {
  type FilterRule,
  GetBucketNotificationConfigurationCommand,
  type LambdaFunctionConfiguration,
  type NotificationConfiguration,
  PutBucketNotificationConfigurationCommand,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import type { LambdaContext } from '../lambda-context.js';
import {
  connectWithPermission,
  emptyWhenMissing,
  permittedSources,
  revokePermissions,
  type TriggerFields,
  type TriggerTarget,
} from './trigger-target.js';

const PRINCIPAL = 's3.amazonaws.com';
const BUCKET_ARN_PREFIX = 'arn:aws:s3:::';
const MAX_KEY_LENGTH = 1024;

const S3_EVENTS = [
  's3:ObjectCreated:*',
  's3:ObjectCreated:Put',
  's3:ObjectCreated:Post',
  's3:ObjectCreated:Copy',
  's3:ObjectCreated:CompleteMultipartUpload',
  's3:ObjectRemoved:*',
  's3:ObjectRemoved:Delete',
  's3:ObjectRemoved:DeleteMarkerCreated',
] as const;

export const s3TriggerSchema = z.object({
  source: z.literal('s3'),
  bucketArn: z.string().startsWith(BUCKET_ARN_PREFIX),
  events: z.array(z.enum(S3_EVENTS)).min(1),
  prefix: z.string().max(MAX_KEY_LENGTH).optional(),
  suffix: z.string().max(MAX_KEY_LENGTH).optional(),
});

type S3TriggerInput = z.infer<typeof s3TriggerSchema>;

export interface S3Trigger extends TriggerFields<'s3'> {
  notificationName: string;
  events: string[];
  prefix: string | null;
  suffix: string | null;
}

function bucketName(bucketArn: string): string {
  return bucketArn.slice(BUCKET_ARN_PREFIX.length);
}

async function readNotifications(
  context: LambdaContext,
  bucket: string,
): Promise<NotificationConfiguration> {
  const response = await context
    .s3()
    .send(new GetBucketNotificationConfigurationCommand({ Bucket: bucket }));
  return {
    TopicConfigurations: response.TopicConfigurations,
    QueueConfigurations: response.QueueConfigurations,
    LambdaFunctionConfigurations: response.LambdaFunctionConfigurations,
    EventBridgeConfiguration: response.EventBridgeConfiguration,
  };
}

/** Put replaces every notification of the bucket, so the others are sent back unchanged. */
async function changeFunctionNotifications(
  context: LambdaContext,
  bucket: string,
  change: (configurations: LambdaFunctionConfiguration[]) => LambdaFunctionConfiguration[],
): Promise<void> {
  const current = await readNotifications(context, bucket);
  await context.s3().send(
    new PutBucketNotificationConfigurationCommand({
      Bucket: bucket,
      NotificationConfiguration: {
        ...current,
        LambdaFunctionConfigurations: change(current.LambdaFunctionConfigurations ?? []),
      },
    }),
  );
}

/** S3 answers the rule names capitalised ("Prefix") and takes them in lower case. */
function ruleValue(rules: FilterRule[] | undefined, name: string): string | null {
  return rules?.find((rule) => rule.Name?.toLowerCase() === name)?.Value || null;
}

async function listBucketTriggers(
  context: LambdaContext,
  target: TriggerTarget,
  bucketArn: string,
): Promise<S3Trigger[]> {
  const bucket = bucketName(bucketArn);
  const { LambdaFunctionConfigurations: configurations = [] } = await readNotifications(
    context,
    bucket,
  );
  return configurations
    .filter(({ LambdaFunctionArn: arn }) => arn === target.functionArn)
    .map(({ Id: notificationName = '', Events: events = [], Filter: filter }) => ({
      id: `s3:${bucket}:${notificationName}`,
      source: 's3',
      sourceArn: bucketArn,
      notificationName,
      events,
      prefix: ruleValue(filter?.Key?.FilterRules, 'prefix'),
      suffix: ruleValue(filter?.Key?.FilterRules, 'suffix'),
    }));
}

export async function listS3Triggers(
  context: LambdaContext,
  target: TriggerTarget,
): Promise<S3Trigger[]> {
  const triggers = await Promise.all(
    permittedSources(target, PRINCIPAL).map((bucketArn) =>
      emptyWhenMissing(listBucketTriggers(context, target, bucketArn)),
    ),
  );
  return triggers.flat();
}

export async function createS3Trigger(
  context: LambdaContext,
  target: TriggerTarget,
  input: S3TriggerInput,
): Promise<void> {
  const rules: FilterRule[] = [];
  if (input.prefix) rules.push({ Name: 'prefix', Value: input.prefix });
  if (input.suffix) rules.push({ Name: 'suffix', Value: input.suffix });
  const configuration: LambdaFunctionConfiguration = {
    Id: randomUUID(),
    LambdaFunctionArn: target.functionArn,
    Events: input.events,
    Filter: rules.length > 0 ? { Key: { FilterRules: rules } } : undefined,
  };
  const permission = { principal: PRINCIPAL, sourceArn: input.bucketArn };
  await connectWithPermission(context, target, permission, () =>
    changeFunctionNotifications(context, bucketName(input.bucketArn), (configurations) => [
      ...configurations,
      configuration,
    ]),
  );
}

export async function removeS3Trigger(
  context: LambdaContext,
  target: TriggerTarget,
  trigger: S3Trigger,
): Promise<void> {
  await changeFunctionNotifications(context, bucketName(trigger.sourceArn), (configurations) =>
    configurations.filter(({ Id: id }) => id !== trigger.notificationName),
  );
  const remaining = await listBucketTriggers(context, target, trigger.sourceArn);
  if (remaining.length > 0) return;
  await revokePermissions(
    context,
    target,
    ({ principal, sourceArn }) => principal === PRINCIPAL && sourceArn === trigger.sourceArn,
  );
}
