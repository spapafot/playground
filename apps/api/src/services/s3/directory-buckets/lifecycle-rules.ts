import {
  DeleteBucketLifecycleCommand,
  GetBucketLifecycleConfigurationCommand,
  PutBucketLifecycleConfigurationCommand,
  type LifecycleRule,
  type LifecycleRuleFilter,
} from '@aws-sdk/client-s3';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { assertLoadedConfiguration } from '../s3-named-items.js';
import { hasErrorName, nullWhenMissing } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';

const NO_CONFIGURATION_ERROR = 'NoSuchLifecycleConfiguration';
const MAX_RULE_ID_LENGTH = 255;

const daysSchema = z.number().int().min(1).nullable();
const bytesSchema = z.number().int().min(0).nullable();

const ruleShape = z.object({
  id: z.string().min(1).max(MAX_RULE_ID_LENGTH),
  isEnabled: z.boolean(),
  prefix: z.string(),
  objectSizeGreaterThan: bytesSchema,
  objectSizeLessThan: bytesSchema,
  expirationDays: daysSchema,
  abortIncompleteUploadDays: daysSchema,
});

const ruleSchema = ruleShape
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
  /** The rules as the page last read them. */
  loaded: z.array(ruleShape).optional(),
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

async function readRules(context: S3AreaContext, name: string): Promise<LifecycleRule[]> {
  const rules = await nullWhenMissing(
    async () => {
      const response = await context
        .s3()
        .send(new GetBucketLifecycleConfigurationCommand({ Bucket: name }));
      return response.Rules ?? [];
    },
    (error) => hasErrorName(error, NO_CONFIGURATION_ERROR),
  );
  return rules ?? [];
}

export async function getDirectoryLifecycleRules(
  context: S3AreaContext,
  name: string,
): Promise<DirectoryLifecycleRule[]> {
  return (await readRules(context, name)).map(toDirectoryLifecycleRule);
}

/**
 * The stored rules with the changes between two lists of the page: rules that it added, changed
 * or removed. The others stay as they are now, and so does a rule that somebody else added.
 */
function applyChanges(
  stored: readonly LifecycleRule[],
  loaded: readonly DirectoryLifecycleRule[],
  desired: readonly DirectoryLifecycleRule[],
): LifecycleRule[] {
  const loadedById = new Map(loaded.map((rule) => [rule.id, rule]));
  const storedById = new Map(stored.map((rule) => [rule.ID ?? '', rule]));
  const desiredIds = new Set(desired.map((rule) => rule.id));
  const removedIds = new Set(loaded.map(({ id }) => id).filter((id) => !desiredIds.has(id)));
  const changed = new Map(
    desired
      .filter((rule) => !isDeepStrictEqual(rule, loadedById.get(rule.id)))
      .map((rule) => [rule.id, toSdkRule(rule)]),
  );
  // A rule that is only deleted goes even when it changed. A renamed one is a deleted and a new one.
  for (const id of changed.size > 0 ? [...changed.keys(), ...removedIds] : []) {
    const current = storedById.get(id);
    assertLoadedConfiguration({
      itemLabel: 'lifecycle rule',
      name: id,
      loaded: loadedById.get(id) ?? null,
      stored: current && toDirectoryLifecycleRule(current),
    });
  }
  return [
    ...stored
      .filter((rule) => !removedIds.has(rule.ID ?? ''))
      .map((rule) => changed.get(rule.ID ?? '') ?? rule),
    ...[...changed].filter(([id]) => !storedById.has(id)).map(([, rule]) => rule),
  ];
}

/**
 * Saves the rules. With the list as the page last read it, only the difference is applied to the
 * stored rules. S3 refuses an empty configuration, so no rules deletes it instead.
 */
export async function putDirectoryLifecycleRules(
  context: S3AreaContext,
  name: string,
  desired: DirectoryLifecycleRule[],
  loaded?: DirectoryLifecycleRule[],
): Promise<void> {
  const rules = loaded
    ? applyChanges(await readRules(context, name), loaded, desired)
    : desired.map(toSdkRule);
  if (rules.length === 0) {
    await context.s3().send(new DeleteBucketLifecycleCommand({ Bucket: name }));
    return;
  }
  await context.s3().send(
    new PutBucketLifecycleConfigurationCommand({
      Bucket: name,
      LifecycleConfiguration: { Rules: rules },
    }),
  );
}
