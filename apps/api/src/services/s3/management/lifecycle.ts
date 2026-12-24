import {
  DeleteBucketLifecycleCommand,
  GetBucketLifecycleConfigurationCommand,
  type LifecycleRule as SdkLifecycleRule,
  PutBucketLifecycleConfigurationCommand,
} from '@aws-sdk/client-s3';
import { isAwsError, toTagSet } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { noSuchItemError, saveNamed } from '../s3-named-items.js';
import { fromSdkFilter } from '../s3-object-filter.js';
import type {
  LifecycleFilter,
  LifecycleRuleInput,
  LoadedLifecycleRule,
  TransitionMinimumSize,
} from './lifecycle-schemas.js';

const ITEM_LABEL = 'lifecycle rule';
const DEFAULT_TRANSITION_MINIMUM: TransitionMinimumSize = 'all_storage_classes_128K';
const HTTP_BAD_REQUEST = 400;
const NO_RULES_FOR_SIZE_MESSAGE =
  'S3 keeps the default minimum object size with the lifecycle rules. Create a lifecycle rule first.';

export interface LifecycleRule extends Omit<
  LifecycleRuleInput,
  'transitions' | 'noncurrentTransitions'
> {
  transitions: { days: number; storageClass: string }[];
  noncurrentTransitions: { days: number; newerVersions: number | null; storageClass: string }[];
  /** Set by other clients only: the rule acts on a fixed date, which the form can't hold. */
  usesDates: boolean;
}

export interface LifecycleConfiguration {
  transitionMinimumSize: string;
  rules: LifecycleRule[];
}

interface StoredConfiguration {
  transitionMinimumSize: TransitionMinimumSize;
  rules: SdkLifecycleRule[];
}

function getRuleName(rule: SdkLifecycleRule): string {
  return rule.ID ?? '';
}

function toLifecycleFilter({ Filter: filter, Prefix: prefix }: SdkLifecycleRule): LifecycleFilter {
  const sizes = filter?.And ?? filter;
  return {
    // Rules written with the old API version have the prefix beside the filter
    ...fromSdkFilter(filter ?? { Prefix: prefix }),
    minObjectSize: sizes?.ObjectSizeGreaterThan ?? null,
    maxObjectSize: sizes?.ObjectSizeLessThan ?? null,
  };
}

/** S3 wants "And" only around more than one condition, and a filter even when there is none. */
function toSdkLifecycleFilter(filter: LifecycleFilter) {
  const tags = toTagSet(filter.tags);
  const [firstTag] = tags;
  const conditions = {
    Prefix: filter.prefix || undefined,
    ObjectSizeGreaterThan: filter.minObjectSize ?? undefined,
    ObjectSizeLessThan: filter.maxObjectSize ?? undefined,
  };
  const conditionCount =
    tags.length + Object.values(conditions).filter((value) => value !== undefined).length;
  if (conditionCount === 0) return { Prefix: '' };
  if (conditionCount === 1) return firstTag ? { Tag: firstTag } : conditions;
  return { And: { ...conditions, Tags: firstTag ? tags : undefined } };
}

function toLifecycleRule(rule: SdkLifecycleRule): LifecycleRule {
  const noncurrentExpiration = rule.NoncurrentVersionExpiration;
  return {
    name: getRuleName(rule),
    enabled: rule.Status === 'Enabled',
    filter: toLifecycleFilter(rule),
    transitions: (rule.Transitions ?? []).map((transition) => ({
      days: transition.Days ?? 0,
      storageClass: transition.StorageClass ?? '',
    })),
    expirationDays: rule.Expiration?.Days ?? null,
    deletesExpiredDeleteMarkers: rule.Expiration?.ExpiredObjectDeleteMarker ?? false,
    noncurrentTransitions: (rule.NoncurrentVersionTransitions ?? []).map((transition) => ({
      days: transition.NoncurrentDays ?? 0,
      newerVersions: transition.NewerNoncurrentVersions ?? null,
      storageClass: transition.StorageClass ?? '',
    })),
    noncurrentExpiration: noncurrentExpiration
      ? {
          days: noncurrentExpiration.NoncurrentDays ?? 0,
          newerVersions: noncurrentExpiration.NewerNoncurrentVersions ?? null,
        }
      : null,
    abortIncompleteUploadsDays: rule.AbortIncompleteMultipartUpload?.DaysAfterInitiation ?? null,
    usesDates:
      rule.Expiration?.Date !== undefined ||
      (rule.Transitions ?? []).some((transition) => transition.Date !== undefined),
  };
}

function toSdkExpiration(input: LifecycleRuleInput): SdkLifecycleRule['Expiration'] {
  if (input.expirationDays !== null) return { Days: input.expirationDays };
  return input.deletesExpiredDeleteMarkers ? { ExpiredObjectDeleteMarker: true } : undefined;
}

function toSdkRule(input: LifecycleRuleInput): SdkLifecycleRule {
  return {
    ID: input.name,
    Status: input.enabled ? 'Enabled' : 'Disabled',
    Filter: toSdkLifecycleFilter(input.filter),
    Transitions:
      input.transitions.length > 0
        ? input.transitions.map(({ days, storageClass }) => ({
            Days: days,
            StorageClass: storageClass,
          }))
        : undefined,
    Expiration: toSdkExpiration(input),
    NoncurrentVersionTransitions:
      input.noncurrentTransitions.length > 0
        ? input.noncurrentTransitions.map(({ days, newerVersions, storageClass }) => ({
            NoncurrentDays: days,
            NewerNoncurrentVersions: newerVersions ?? undefined,
            StorageClass: storageClass,
          }))
        : undefined,
    NoncurrentVersionExpiration: input.noncurrentExpiration
      ? {
          NoncurrentDays: input.noncurrentExpiration.days,
          NewerNoncurrentVersions: input.noncurrentExpiration.newerVersions ?? undefined,
        }
      : undefined,
    AbortIncompleteMultipartUpload:
      input.abortIncompleteUploadsDays === null
        ? undefined
        : { DaysAfterInitiation: input.abortIncompleteUploadsDays },
  };
}

async function readConfiguration(context: S3Context, bucket: string): Promise<StoredConfiguration> {
  try {
    const response = await context
      .s3()
      .send(new GetBucketLifecycleConfigurationCommand({ Bucket: bucket }));
    return {
      transitionMinimumSize:
        response.TransitionDefaultMinimumObjectSize ?? DEFAULT_TRANSITION_MINIMUM,
      rules: response.Rules ?? [],
    };
  } catch (error) {
    if (!isAwsError(error, 'NoSuchLifecycleConfiguration')) throw error;
    return { transitionMinimumSize: DEFAULT_TRANSITION_MINIMUM, rules: [] };
  }
}

/** The other rules go back exactly as S3 returned them, whatever a form can't show of them. */
async function writeConfiguration(
  context: S3Context,
  bucket: string,
  { rules, transitionMinimumSize }: StoredConfiguration,
): Promise<void> {
  if (rules.length === 0) {
    await context.s3().send(new DeleteBucketLifecycleCommand({ Bucket: bucket }));
    return;
  }
  await context.s3().send(
    new PutBucketLifecycleConfigurationCommand({
      Bucket: bucket,
      LifecycleConfiguration: { Rules: rules },
      TransitionDefaultMinimumObjectSize: transitionMinimumSize,
    }),
  );
}

export async function getLifecycleConfiguration(
  context: S3Context,
  bucket: string,
): Promise<LifecycleConfiguration> {
  const configuration = await readConfiguration(context, bucket);
  return { ...configuration, rules: configuration.rules.map(toLifecycleRule) };
}

/**
 * Adds a rule, or replaces the one named previousName. The form holds everything of a rule except
 * dates, and offers no edit of a rule with a date.
 */
export async function saveLifecycleRule(
  context: S3Context,
  bucket: string,
  input: LifecycleRuleInput,
  previousName: string | null,
  loaded?: LoadedLifecycleRule | null,
): Promise<void> {
  const configuration = await readConfiguration(context, bucket);
  const rules = saveNamed({
    items: configuration.rules,
    getName: getRuleName,
    toSaved: () => toSdkRule(input),
    previousName,
    itemLabel: ITEM_LABEL,
    toState: toLifecycleRule,
    loaded,
  });
  await writeConfiguration(context, bucket, { ...configuration, rules });
}

export async function setLifecycleRuleEnabled(
  context: S3Context,
  bucket: string,
  name: string,
  enabled: boolean,
): Promise<void> {
  const configuration = await readConfiguration(context, bucket);
  if (!configuration.rules.some((rule) => getRuleName(rule) === name)) {
    throw noSuchItemError(ITEM_LABEL, name);
  }
  await writeConfiguration(context, bucket, {
    ...configuration,
    rules: configuration.rules.map((rule) =>
      getRuleName(rule) === name ? { ...rule, Status: enabled ? 'Enabled' : 'Disabled' } : rule,
    ),
  });
}

export async function deleteLifecycleRules(
  context: S3Context,
  bucket: string,
  names: string[],
): Promise<void> {
  const configuration = await readConfiguration(context, bucket);
  await writeConfiguration(context, bucket, {
    ...configuration,
    rules: configuration.rules.filter((rule) => !names.includes(getRuleName(rule))),
  });
}

/**
 * S3 keeps this setting with the rules and refuses a configuration without rules, so a bucket
 * without rules has none to change.
 */
export async function setTransitionMinimumSize(
  context: S3Context,
  bucket: string,
  transitionMinimumSize: TransitionMinimumSize,
): Promise<void> {
  const configuration = await readConfiguration(context, bucket);
  if (configuration.rules.length === 0) {
    throw Object.assign(new Error(NO_RULES_FOR_SIZE_MESSAGE), {
      name: 'InvalidRequest',
      $metadata: { httpStatusCode: HTTP_BAD_REQUEST },
    });
  }
  await writeConfiguration(context, bucket, { ...configuration, transitionMinimumSize });
}
