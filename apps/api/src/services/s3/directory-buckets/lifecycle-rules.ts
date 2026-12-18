import {
  DeleteBucketLifecycleCommand,
  GetBucketLifecycleConfigurationCommand,
  PutBucketLifecycleConfigurationCommand,
  type LifecycleRule,
  type LifecycleRuleFilter,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import { hasErrorName, nullWhenMissing } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';

const NO_CONFIGURATION_ERROR = 'NoSuchLifecycleConfiguration';
const MAX_RULE_ID_LENGTH = 255;

const daysSchema = z.number().int().min(1).nullable();
const bytesSchema = z.number().int().min(0).nullable();

const ruleSchema = z
  .object({
    id: z.string().min(1).max(MAX_RULE_ID_LENGTH),
    isEnabled: z.boolean(),
    prefix: z.string(),
    objectSizeGreaterThan: bytesSchema,
    objectSizeLessThan: bytesSchema,
    expirationDays: daysSchema,
    abortIncompleteUploadDays: daysSchema,
  })
  .refine((rule) => rule.expirationDays !== null || rule.abortIncompleteUploadDays !== null, {
    message: 'Choose at least one lifecycle rule action',
  })
  .refine(
    (rule) =>
      rule.objectSizeGreaterThan === null ||
      rule.objectSizeLessThan === null ||
      rule.objectSizeLessThan > rule.objectSizeGreaterThan,
    { message: 'The maximum object size must be larger than the minimum' },
  )
  // S3 refuses to abort uploads by object size, because an upload has no size yet
  .refine(
    (rule) =>
      rule.abortIncompleteUploadDays === null ||
      (rule.objectSizeGreaterThan === null && rule.objectSizeLessThan === null),
    { message: 'Incomplete multipart uploads can only be filtered by prefix' },
  );

export const lifecycleRulesBodySchema = z.object({
  rules: z
    .array(ruleSchema)
    .refine((rules) => new Set(rules.map((rule) => rule.id)).size === rules.length, {
      message: 'Each lifecycle rule needs its own name',
    }),
});

export type DirectoryLifecycleRule = z.infer<typeof ruleSchema>;

function toFilter(rule: DirectoryLifecycleRule): LifecycleRuleFilter {
  const conditions = {
    ...(rule.prefix ? { Prefix: rule.prefix } : {}),
    ...(rule.objectSizeGreaterThan === null
      ? {}
      : { ObjectSizeGreaterThan: rule.objectSizeGreaterThan }),
    ...(rule.objectSizeLessThan === null ? {} : { ObjectSizeLessThan: rule.objectSizeLessThan }),
  };
  return Object.keys(conditions).length > 1 ? { And: conditions } : conditions;
}

function toSdkRule(rule: DirectoryLifecycleRule): LifecycleRule {
  return {
    ID: rule.id,
    Status: rule.isEnabled ? 'Enabled' : 'Disabled',
    Filter: toFilter(rule),
    Expiration: rule.expirationDays === null ? undefined : { Days: rule.expirationDays },
    AbortIncompleteMultipartUpload:
      rule.abortIncompleteUploadDays === null
        ? undefined
        : { DaysAfterInitiation: rule.abortIncompleteUploadDays },
  };
}

export function toDirectoryLifecycleRule(rule: LifecycleRule): DirectoryLifecycleRule {
  const filter = rule.Filter?.And ?? rule.Filter;
  return {
    id: rule.ID ?? '',
    isEnabled: rule.Status === 'Enabled',
    prefix: filter?.Prefix ?? rule.Prefix ?? '',
    objectSizeGreaterThan: filter?.ObjectSizeGreaterThan ?? null,
    objectSizeLessThan: filter?.ObjectSizeLessThan ?? null,
    expirationDays: rule.Expiration?.Days ?? null,
    abortIncompleteUploadDays: rule.AbortIncompleteMultipartUpload?.DaysAfterInitiation ?? null,
  };
}

export async function getDirectoryLifecycleRules(
  context: S3AreaContext,
  name: string,
): Promise<DirectoryLifecycleRule[]> {
  const rules = await nullWhenMissing(
    async () => {
      const response = await context
        .s3()
        .send(new GetBucketLifecycleConfigurationCommand({ Bucket: name }));
      return response.Rules ?? [];
    },
    (error) => hasErrorName(error, NO_CONFIGURATION_ERROR),
  );
  return (rules ?? []).map(toDirectoryLifecycleRule);
}

/** Replaces every rule. S3 refuses an empty configuration, so no rules deletes it instead. */
export async function putDirectoryLifecycleRules(
  context: S3AreaContext,
  name: string,
  rules: DirectoryLifecycleRule[],
): Promise<void> {
  if (rules.length === 0) {
    await context.s3().send(new DeleteBucketLifecycleCommand({ Bucket: name }));
    return;
  }
  await context.s3().send(
    new PutBucketLifecycleConfigurationCommand({
      Bucket: name,
      LifecycleConfiguration: { Rules: rules.map(toSdkRule) },
    }),
  );
}
