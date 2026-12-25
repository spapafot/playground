import { changedFields } from '../../../utils/changed-fields';
import {
  editableTags,
  fromTagMap,
  toTagMap,
  validateTags,
  type TagDraft,
} from '../../../utils/tags';
import {
  archivePolicyText,
  DEFAULT_ARCHIVE_RETENTION_DAYS,
  validateArchiveRetention,
} from '../archive/archive-policy';
import {
  buildDeliveryLoggingAttributes,
  buildDeliveryLoggingChanges,
  DEFAULT_DELIVERY_LOGGING_VALUES,
  type DeliveryLoggingErrors,
  type DeliveryLoggingValues,
  deliveryLoggingValuesFrom,
  validateDeliveryLogging,
} from '../delivery-logging/delivery-logging-model';
import type { TopicDetail, TopicType } from '../sns-types';

export type TopicFormMode = 'create' | 'edit';
export type PolicyMethod = 'basic' | 'advanced';
export type AccessScope = 'owner' | 'everyone' | 'specified';
export type FifoThroughputScope = 'MessageGroup' | 'Topic';
export type TracingMode = 'Active' | 'PassThrough';
export type BackoffFunction = 'arithmetic' | 'exponential' | 'geometric' | 'linear';

export interface DeliveryPolicyValues {
  /** Numbers are kept as typed text so inputs can hold incomplete values. */
  numRetries: string;
  numNoDelayRetries: string;
  minDelayTarget: string;
  maxDelayTarget: string;
  numMinDelayRetries: string;
  numMaxDelayRetries: string;
  /** Empty for no throttling. */
  maxReceivesPerSecond: string;
  headerContentType: string;
  backoffFunction: BackoffFunction;
  disableSubscriptionOverrides: boolean;
}

export type DeliveryPolicyField = Exclude<
  keyof DeliveryPolicyValues,
  'headerContentType' | 'backoffFunction' | 'disableSubscriptionOverrides'
>;

export interface TopicFormValues {
  type: TopicType;
  /** As typed; for FIFO topics the ".fifo" suffix is optional and added on submit. */
  name: string;
  fifoThroughputScope: FifoThroughputScope;
  displayName: string;
  maximumMessageSizeKib: string;
  contentBasedDeduplication: boolean;
  encryptionEnabled: boolean;
  kmsKeyId: string;
  policyMethod: PolicyMethod;
  publishers: AccessScope;
  publisherAccounts: string;
  subscribers: AccessScope;
  subscriberAccounts: string;
  advancedPolicy: string;
  useDefaultDeliveryPolicy: boolean;
  deliveryPolicy: DeliveryPolicyValues;
  /** The policy that a topic was opened with. Its members without a field stay as they are. */
  storedDeliveryPolicy: string | null;
  /** FIFO topics only. */
  archiveEnabled: boolean;
  archiveRetentionDays: string;
  deliveryLogging: DeliveryLoggingValues;
  tags: TagDraft[];
  tracing: TracingMode;
}

export type TopicFormField =
  | 'name'
  | 'displayName'
  | 'maximumMessageSize'
  | 'kmsKeyId'
  | 'publisherAccounts'
  | 'subscriberAccounts'
  | 'advancedPolicy'
  | 'archiveRetentionDays';

export interface TopicFormErrors {
  fields: Partial<Record<TopicFormField, string>>;
  deliveryPolicy: Partial<Record<DeliveryPolicyField, string>>;
  deliveryLogging: DeliveryLoggingErrors;
  /** One entry per tag row, null when the row is valid. */
  tagKeys: Array<string | null>;
}

/** Account and region of the emulator; both are part of every topic ARN. */
export interface TopicFormContext {
  accountId: string;
  region: string;
}

export const FIFO_SUFFIX = '.fifo';
export const DEFAULT_KMS_KEY_ID = 'alias/aws/sns';
export const DEFAULT_MAXIMUM_MESSAGE_SIZE_KIB = 256;
export const DEFAULT_CONTENT_TYPE = 'text/plain; charset=UTF-8';
export const CONTENT_TYPES = [
  DEFAULT_CONTENT_TYPE,
  'text/plain',
  'application/json',
  'application/json; charset=UTF-8',
  'application/xml',
  'text/xml',
  'text/html',
];
export const BACKOFF_FUNCTIONS: BackoffFunction[] = [
  'arithmetic',
  'exponential',
  'geometric',
  'linear',
];

const MAX_TOPIC_NAME_LENGTH = 256;
const MAX_DISPLAY_NAME_LENGTH = 100;
const TOPIC_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const ACCOUNT_ID_PATTERN = /^\d{12}$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const BYTES_PER_KIBIBYTE = 1024;
const JSON_INDENT_SPACES = 2;
const POLICY_VERSION = '2008-10-17';

/** In the order the console's JSON preview lists them. */
const OWNER_ACTIONS = [
  'SNS:Publish',
  'SNS:RemovePermission',
  'SNS:SetTopicAttributes',
  'SNS:DeleteTopic',
  'SNS:ListSubscriptionsByTopic',
  'SNS:GetTopicAttributes',
  'SNS:AddPermission',
  'SNS:Subscribe',
];

const LIMITS = {
  maximumMessageSizeKib: { min: 1, max: 1024 },
  numRetries: { min: 0, max: 100 },
  delaySeconds: { min: 1, max: 3600 },
  maxReceivesPerSecond: { min: 1, max: Number.MAX_SAFE_INTEGER },
};

export const CONSTRAINTS = {
  name:
    'Maximum 256 characters. Can include alphanumeric characters, hyphens (-) and ' +
    'underscores (_).',
  fifoName: 'FIFO topic names must end with ".fifo".',
  displayName: 'Maximum 100 characters.',
  maximumMessageSize: 'Should be between 1 KiB and 1024 KiB.',
  numRetries: 'Should be between 0 and 100.',
  retryCount: 'Should be 0 or more.',
  delay: 'Should be between 1 and 3600 seconds.',
  maxReceivesPerSecond: 'Receives per second, 1 or more. Leave empty for no limit.',
};

export const DEFAULT_DELIVERY_POLICY_VALUES: DeliveryPolicyValues = {
  numRetries: '3',
  numNoDelayRetries: '0',
  minDelayTarget: '20',
  maxDelayTarget: '20',
  numMinDelayRetries: '0',
  numMaxDelayRetries: '0',
  maxReceivesPerSecond: '',
  headerContentType: DEFAULT_CONTENT_TYPE,
  backoffFunction: 'linear',
  disableSubscriptionOverrides: false,
};

export function createDefaultValues(): TopicFormValues {
  return {
    // The console opens the form with FIFO selected.
    type: 'FIFO',
    name: '',
    fifoThroughputScope: 'MessageGroup',
    displayName: '',
    maximumMessageSizeKib: String(DEFAULT_MAXIMUM_MESSAGE_SIZE_KIB),
    contentBasedDeduplication: false,
    encryptionEnabled: false,
    kmsKeyId: DEFAULT_KMS_KEY_ID,
    policyMethod: 'basic',
    publishers: 'owner',
    publisherAccounts: '',
    subscribers: 'owner',
    subscriberAccounts: '',
    advancedPolicy: '',
    useDefaultDeliveryPolicy: true,
    deliveryPolicy: DEFAULT_DELIVERY_POLICY_VALUES,
    storedDeliveryPolicy: null,
    archiveEnabled: false,
    archiveRetentionDays: DEFAULT_ARCHIVE_RETENTION_DAYS,
    deliveryLogging: DEFAULT_DELIVERY_LOGGING_VALUES,
    tags: [],
    tracing: 'PassThrough',
  };
}

function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim();
  return WHOLE_NUMBER_PATTERN.test(trimmed) ? Number(trimmed) : null;
}

/** The CLI can set any number of bytes, so a part of a KiB is valid when it is whole bytes. */
function parseKibibytes(text: string): number | null {
  const kibibytes = Number(text.trim() || Number.NaN);
  return Number.isInteger(kibibytes * BYTES_PER_KIBIBYTE) ? kibibytes : null;
}

function isWithin(value: number | null, limits: { min: number; max: number }): boolean {
  return value !== null && value >= limits.min && value <= limits.max;
}

function parseJsonObject(text: string | null | undefined): Record<string, unknown> | null {
  if (!text) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** The name sent to SNS: FIFO names get ".fifo" unless the user already typed it. */
export function fullTopicName(values: Pick<TopicFormValues, 'type' | 'name'>): string {
  const name = values.name.trim();
  if (values.type !== 'FIFO' || name === '' || name.endsWith(FIFO_SUFFIX)) {
    return name;
  }
  return `${name}${FIFO_SUFFIX}`;
}

/**
 * The Resource of the generated policy. With no name yet the console shows a Standard ARN
 * that ends in ":" and an empty Resource for FIFO.
 */
export function buildTopicResource(values: TopicFormValues, context: TopicFormContext): string {
  const name = fullTopicName(values);
  if (name === '' && values.type === 'FIFO') {
    return '';
  }
  return `arn:aws:sns:${context.region}:${context.accountId}:${name}`;
}

export function parseAccountIds(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((accountId) => accountId.trim())
    .filter((accountId) => accountId !== '');
}

interface PolicyStatement {
  Sid: string;
  Effect: 'Allow';
  Principal: { AWS: string | string[] };
  Action: string | string[];
  Resource: string;
  Condition?: Record<string, Record<string, string>>;
}

function accessStatement(
  sid: string,
  action: string,
  scope: AccessScope,
  accounts: string,
  resource: string,
): PolicyStatement[] {
  if (scope === 'owner') {
    return [];
  }
  const principal = scope === 'everyone' ? '*' : parseAccountIds(accounts);
  return [
    {
      Sid: sid,
      Effect: 'Allow',
      Principal: { AWS: principal },
      Action: action,
      Resource: resource,
    },
  ];
}

/** The policy the "Basic" method generates from the Publishers and Subscribers choices. */
export function buildBasicPolicy(values: TopicFormValues, context: TopicFormContext): object {
  const resource = buildTopicResource(values, context);
  const statements: PolicyStatement[] = [
    {
      Sid: '__default_statement_ID',
      Effect: 'Allow',
      Principal: { AWS: '*' },
      Action: OWNER_ACTIONS,
      Resource: resource,
      Condition: { StringEquals: { 'AWS:SourceAccount': context.accountId } },
    },
    ...accessStatement(
      '__console_pub_0',
      'SNS:Publish',
      values.publishers,
      values.publisherAccounts,
      resource,
    ),
    ...accessStatement(
      '__console_sub_0',
      'SNS:Subscribe',
      values.subscribers,
      values.subscriberAccounts,
      resource,
    ),
  ];
  return { Version: POLICY_VERSION, Id: '__default_policy_ID', Statement: statements };
}

export function formatJson(value: object): string {
  return JSON.stringify(value, null, JSON_INDENT_SPACES);
}

/** Returns the text unchanged when it is not valid JSON, so a broken policy is still visible. */
function prettyPrintJson(text: string): string {
  const parsed = parseJsonObject(text);
  return parsed ? formatJson(parsed) : text;
}

/** Shows the typed number in the preview, or the raw text while it is not a whole number. */
function previewNumber(text: string): number | string {
  return parseWholeNumber(text) ?? text;
}

export function buildDeliveryPolicy(values: DeliveryPolicyValues): Record<string, unknown> {
  const maxReceives = values.maxReceivesPerSecond.trim();
  return {
    http: {
      defaultHealthyRetryPolicy: {
        numRetries: previewNumber(values.numRetries),
        numNoDelayRetries: previewNumber(values.numNoDelayRetries),
        minDelayTarget: previewNumber(values.minDelayTarget),
        maxDelayTarget: previewNumber(values.maxDelayTarget),
        numMinDelayRetries: previewNumber(values.numMinDelayRetries),
        numMaxDelayRetries: previewNumber(values.numMaxDelayRetries),
        backoffFunction: values.backoffFunction,
      },
      disableSubscriptionOverrides: values.disableSubscriptionOverrides,
      ...(maxReceives
        ? { defaultThrottlePolicy: { maxReceivesPerSecond: previewNumber(maxReceives) } }
        : {}),
      defaultRequestPolicy: { headerContentType: values.headerContentType },
    },
  };
}

/** Where the delivery policy document keeps each field, inside its "http" member. */
const DELIVERY_POLICY_GROUPS: Record<keyof DeliveryPolicyValues, string | null> = {
  numRetries: 'defaultHealthyRetryPolicy',
  numNoDelayRetries: 'defaultHealthyRetryPolicy',
  minDelayTarget: 'defaultHealthyRetryPolicy',
  maxDelayTarget: 'defaultHealthyRetryPolicy',
  numMinDelayRetries: 'defaultHealthyRetryPolicy',
  numMaxDelayRetries: 'defaultHealthyRetryPolicy',
  backoffFunction: 'defaultHealthyRetryPolicy',
  maxReceivesPerSecond: 'defaultThrottlePolicy',
  headerContentType: 'defaultRequestPolicy',
  disableSubscriptionOverrides: null,
};

/**
 * The policy that a save stores. SNS replaces the whole document, so the fields that the user
 * changed go into the stored one, which can hold members that the form does not show.
 */
export function editDeliveryPolicy(stored: string | null, values: DeliveryPolicyValues): object {
  const builtPolicy = buildDeliveryPolicy(values);
  const storedPolicy = parseJsonObject(stored);
  if (!storedPolicy) return builtPolicy;

  const builtHttp = readObject(builtPolicy, 'http');
  const http = { ...readObject(storedPolicy, 'http') };
  for (const field of Object.keys(changedFields(deliveryPolicyValuesFromJson(stored), values))) {
    const group = DELIVERY_POLICY_GROUPS[field as keyof DeliveryPolicyValues];
    // Without a receive rate its member is undefined, so the JSON leaves it out: no limit
    if (group) {
      http[group] = { ...readObject(http, group), [field]: readObject(builtHttp, group)?.[field] };
    } else {
      http[field] = builtHttp?.[field];
    }
  }
  return { ...storedPolicy, http };
}

function readObject(
  source: Record<string, unknown> | null,
  key: string,
): Record<string, unknown> | null {
  const value = source?.[key];
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readNumberText(
  source: Record<string, unknown> | null,
  key: string,
  fallback: string,
): string {
  const value = source?.[key];
  return typeof value === 'number' ? String(value) : fallback;
}

function isBackoffFunction(value: unknown): value is BackoffFunction {
  return typeof value === 'string' && (BACKOFF_FUNCTIONS as string[]).includes(value);
}

/** Reads a stored DeliveryPolicy, falling back to the default for every missing field. */
export function deliveryPolicyValuesFromJson(text: string | null): DeliveryPolicyValues {
  const defaults = DEFAULT_DELIVERY_POLICY_VALUES;
  const http = readObject(parseJsonObject(text), 'http');
  const retryPolicy = readObject(http, 'defaultHealthyRetryPolicy');
  const throttlePolicy = readObject(http, 'defaultThrottlePolicy');
  const requestPolicy = readObject(http, 'defaultRequestPolicy');
  const backoffFunction = retryPolicy?.backoffFunction;
  const contentType = requestPolicy?.headerContentType;

  return {
    numRetries: readNumberText(retryPolicy, 'numRetries', defaults.numRetries),
    numNoDelayRetries: readNumberText(retryPolicy, 'numNoDelayRetries', defaults.numNoDelayRetries),
    minDelayTarget: readNumberText(retryPolicy, 'minDelayTarget', defaults.minDelayTarget),
    maxDelayTarget: readNumberText(retryPolicy, 'maxDelayTarget', defaults.maxDelayTarget),
    numMinDelayRetries: readNumberText(
      retryPolicy,
      'numMinDelayRetries',
      defaults.numMinDelayRetries,
    ),
    numMaxDelayRetries: readNumberText(
      retryPolicy,
      'numMaxDelayRetries',
      defaults.numMaxDelayRetries,
    ),
    maxReceivesPerSecond: readNumberText(throttlePolicy, 'maxReceivesPerSecond', ''),
    headerContentType: typeof contentType === 'string' ? contentType : defaults.headerContentType,
    backoffFunction: isBackoffFunction(backoffFunction)
      ? backoffFunction
      : defaults.backoffFunction,
    disableSubscriptionOverrides: http?.disableSubscriptionOverrides === true,
  };
}

/** Prefills the edit form from an existing topic. */
export function valuesFromTopic(topic: TopicDetail): TopicFormValues {
  const defaults = createDefaultValues();
  return {
    ...defaults,
    type: topic.type,
    name: topic.name,
    fifoThroughputScope: topic.fifoThroughputScope === 'Topic' ? 'Topic' : 'MessageGroup',
    displayName: topic.displayName,
    maximumMessageSizeKib: String(topic.maximumMessageSize / BYTES_PER_KIBIBYTE),
    contentBasedDeduplication: topic.contentBasedDeduplication ?? false,
    encryptionEnabled: topic.kmsMasterKeyId !== null,
    kmsKeyId: topic.kmsMasterKeyId ?? DEFAULT_KMS_KEY_ID,
    // A stored policy cannot be mapped back to the Basic choices, so it is edited as JSON.
    policyMethod: topic.policy ? 'advanced' : 'basic',
    advancedPolicy: topic.policy ? prettyPrintJson(topic.policy) : '',
    useDefaultDeliveryPolicy: topic.deliveryPolicy === null,
    deliveryPolicy: deliveryPolicyValuesFromJson(topic.deliveryPolicy),
    storedDeliveryPolicy: topic.deliveryPolicy,
    archiveEnabled: topic.archiveRetentionDays !== null,
    archiveRetentionDays: String(topic.archiveRetentionDays ?? DEFAULT_ARCHIVE_RETENTION_DAYS),
    deliveryLogging: deliveryLoggingValuesFrom(topic.deliveryLogging),
    tags: fromTagMap(editableTags(topic.tags)),
    tracing: topic.tracingConfig === 'Active' ? 'Active' : 'PassThrough',
  };
}

function validateName(values: TopicFormValues): string | undefined {
  const name = fullTopicName(values);
  if (name === '') {
    return 'Topic name is required.';
  }
  if (name.length > MAX_TOPIC_NAME_LENGTH) {
    return `A topic name can have up to ${MAX_TOPIC_NAME_LENGTH} characters.`;
  }
  const baseName = values.type === 'FIFO' ? name.slice(0, -FIFO_SUFFIX.length) : name;
  if (!TOPIC_NAME_PATTERN.test(baseName)) {
    return 'A topic name can include only alphanumeric characters, hyphens (-) and underscores (_).';
  }
  return undefined;
}

function validateAccounts(scope: AccessScope, text: string): string | undefined {
  if (scope !== 'specified') {
    return undefined;
  }
  const accountIds = parseAccountIds(text);
  if (accountIds.length === 0) {
    return 'Enter at least one AWS account ID.';
  }
  const invalidAccountId = accountIds.find((accountId) => !ACCOUNT_ID_PATTERN.test(accountId));
  return invalidAccountId ? `"${invalidAccountId}" is not a 12-digit AWS account ID.` : undefined;
}

export function validateDeliveryPolicy(
  values: DeliveryPolicyValues,
): Partial<Record<DeliveryPolicyField, string>> {
  const errors: Partial<Record<DeliveryPolicyField, string>> = {};
  const numRetries = parseWholeNumber(values.numRetries);
  const minDelay = parseWholeNumber(values.minDelayTarget);
  const maxDelay = parseWholeNumber(values.maxDelayTarget);
  const retryCounts = {
    numNoDelayRetries: parseWholeNumber(values.numNoDelayRetries),
    numMinDelayRetries: parseWholeNumber(values.numMinDelayRetries),
    numMaxDelayRetries: parseWholeNumber(values.numMaxDelayRetries),
  };

  if (!isWithin(numRetries, LIMITS.numRetries)) {
    errors.numRetries = CONSTRAINTS.numRetries;
  }
  for (const [field, count] of Object.entries(retryCounts)) {
    if (count === null) {
      errors[field as DeliveryPolicyField] = CONSTRAINTS.retryCount;
    }
  }
  if (!isWithin(minDelay, LIMITS.delaySeconds)) {
    errors.minDelayTarget = CONSTRAINTS.delay;
  }
  if (!isWithin(maxDelay, LIMITS.delaySeconds)) {
    errors.maxDelayTarget = CONSTRAINTS.delay;
  } else if (minDelay !== null && maxDelay !== null && minDelay > maxDelay) {
    errors.maxDelayTarget = 'The maximum delay must be at least the minimum delay.';
  }
  const countValues = Object.values(retryCounts);
  if (numRetries !== null && countValues.every((count) => count !== null)) {
    const total = countValues.reduce<number>((sum, count) => sum + (count ?? 0), 0);
    if (total > numRetries) {
      errors.numRetries =
        'The retries without delay, minimum delay retries and maximum delay ' +
        'retries together cannot exceed the number of retries.';
    }
  }
  const maxReceives = values.maxReceivesPerSecond.trim();
  if (maxReceives !== '' && !isWithin(parseWholeNumber(maxReceives), LIMITS.maxReceivesPerSecond)) {
    errors.maxReceivesPerSecond = CONSTRAINTS.maxReceivesPerSecond;
  }
  return errors;
}

function withoutUndefined<Field extends string>(
  fields: Partial<Record<Field, string | undefined>>,
): Partial<Record<Field, string>> {
  return Object.fromEntries(
    Object.entries(fields).filter(([, message]) => message !== undefined),
  ) as Partial<Record<Field, string>>;
}

export function validateTopicForm(values: TopicFormValues, mode: TopicFormMode): TopicFormErrors {
  const fields: Partial<Record<TopicFormField, string | undefined>> = {};

  if (mode === 'create') {
    fields.name = validateName(values);
  }
  if (values.displayName.trim().length > MAX_DISPLAY_NAME_LENGTH) {
    fields.displayName = CONSTRAINTS.displayName;
  }
  if (!isWithin(parseKibibytes(values.maximumMessageSizeKib), LIMITS.maximumMessageSizeKib)) {
    fields.maximumMessageSize = CONSTRAINTS.maximumMessageSize;
  }
  if (values.encryptionEnabled && values.kmsKeyId.trim() === '') {
    fields.kmsKeyId = 'Enter a KMS key.';
  }
  if (values.policyMethod === 'basic') {
    fields.publisherAccounts = validateAccounts(values.publishers, values.publisherAccounts);
    fields.subscriberAccounts = validateAccounts(values.subscribers, values.subscriberAccounts);
  } else if (parseJsonObject(values.advancedPolicy) === null) {
    fields.advancedPolicy = 'The access policy must be a valid JSON object.';
  }
  if (values.type === 'FIFO' && values.archiveEnabled) {
    fields.archiveRetentionDays = validateArchiveRetention(values.archiveRetentionDays);
  }
  const checksDeliveryPolicy = values.type === 'Standard' && !values.useDefaultDeliveryPolicy;

  return {
    fields: withoutUndefined(fields),
    deliveryPolicy: checksDeliveryPolicy ? validateDeliveryPolicy(values.deliveryPolicy) : {},
    deliveryLogging: validateDeliveryLogging(values.deliveryLogging, values.type),
    tagKeys: validateTags(values.tags),
  };
}

export function hasErrors(errors: TopicFormErrors): boolean {
  return (
    Object.keys(errors.fields).length > 0 ||
    Object.keys(errors.deliveryPolicy).length > 0 ||
    Object.keys(errors.deliveryLogging).length > 0 ||
    errors.tagKeys.some((message) => message !== null)
  );
}

function maximumMessageSizeBytes(values: TopicFormValues): number {
  return Number(values.maximumMessageSizeKib.trim()) * BYTES_PER_KIBIBYTE;
}

function policyText(values: TopicFormValues, context: TopicFormContext): string {
  const policy =
    values.policyMethod === 'advanced'
      ? (parseJsonObject(values.advancedPolicy) ?? {})
      : buildBasicPolicy(values, context);
  return JSON.stringify(policy);
}

function deliveryPolicyText(values: TopicFormValues): string {
  return values.useDefaultDeliveryPolicy
    ? ''
    : JSON.stringify(editDeliveryPolicy(values.storedDeliveryPolicy, values.deliveryPolicy));
}

function usesDefaultAccess(values: TopicFormValues): boolean {
  return (
    values.policyMethod === 'basic' &&
    values.publishers === 'owner' &&
    values.subscribers === 'owner'
  );
}

/**
 * Raw SNS attributes for a new topic from valid form values. Settings left at their default
 * are not sent, so the emulator applies its own defaults (it writes its own owner policy).
 */
export function buildCreateAttributes(
  values: TopicFormValues,
  context: TopicFormContext,
): Record<string, string> {
  const isFifo = values.type === 'FIFO';
  const displayName = values.displayName.trim();
  const sizeBytes = maximumMessageSizeBytes(values);
  const sendsDeliveryPolicy = !isFifo && !values.useDefaultDeliveryPolicy;

  return {
    ...(isFifo
      ? {
          FifoTopic: 'true',
          FifoThroughputScope: values.fifoThroughputScope,
          ContentBasedDeduplication: String(values.contentBasedDeduplication),
        }
      : {}),
    ...(displayName ? { DisplayName: displayName } : {}),
    ...(sizeBytes !== DEFAULT_MAXIMUM_MESSAGE_SIZE_KIB * BYTES_PER_KIBIBYTE
      ? { MaximumMessageSize: String(sizeBytes) }
      : {}),
    ...(values.encryptionEnabled ? { KmsMasterKeyId: values.kmsKeyId.trim() } : {}),
    ...(usesDefaultAccess(values) ? {} : { Policy: policyText(values, context) }),
    ...(sendsDeliveryPolicy ? { DeliveryPolicy: deliveryPolicyText(values) } : {}),
    ...(isFifo && values.archiveEnabled
      ? { ArchivePolicy: archivePolicyText(true, values.archiveRetentionDays) }
      : {}),
    ...buildDeliveryLoggingAttributes(values.deliveryLogging, values.type),
    ...(values.tracing === 'Active' ? { TracingConfig: 'Active' } : {}),
  };
}

/** Every attribute the Edit topic page controls, in the form SNS stores it. */
function buildEditableAttributes(
  values: TopicFormValues,
  context: TopicFormContext,
): Record<string, string> {
  return {
    DisplayName: values.displayName.trim(),
    MaximumMessageSize: String(maximumMessageSizeBytes(values)),
    // An empty value clears the key, which turns encryption off.
    KmsMasterKeyId: values.encryptionEnabled ? values.kmsKeyId.trim() : '',
    Policy: policyText(values, context),
    TracingConfig: values.tracing,
    ...(values.type === 'FIFO'
      ? {
          ContentBasedDeduplication: String(values.contentBasedDeduplication),
          ArchivePolicy: archivePolicyText(values.archiveEnabled, values.archiveRetentionDays),
        }
      : { DeliveryPolicy: deliveryPolicyText(values) }),
  };
}

/**
 * The attributes whose value differs between the prefilled and the submitted form. Both
 * sides go through the same conversion, so formatting-only changes are not sent.
 */
export function buildEditAttributes(
  initialValues: TopicFormValues,
  values: TopicFormValues,
  context: TopicFormContext,
): Record<string, string> {
  const initial = buildEditableAttributes(initialValues, context);
  const current = buildEditableAttributes(values, context);
  return {
    ...Object.fromEntries(
      Object.entries(current).filter(([attributeName, value]) => initial[attributeName] !== value),
    ),
    ...buildDeliveryLoggingChanges(
      initialValues.deliveryLogging,
      values.deliveryLogging,
      values.type,
    ),
  };
}

export function buildTags(tags: TagDraft[]): Record<string, string> {
  return toTagMap(tags);
}
