import type { QueueDetail, QueueType } from '../../../api/types';
import {
  durationToSeconds,
  parseWholeNumber,
  secondsToDuration,
  type DurationValue,
  type TimeUnit,
} from '../../../utils/duration';
import { editableTags, fromTagMap } from '../../../utils/tags';

export type QueueFormMode = 'create' | 'edit';
export type EncryptionKeyType = 'sse-sqs' | 'sse-kms';
export type PolicyMethod = 'basic' | 'advanced';
export type AccessScope = 'owner' | 'specified';
export type RedrivePermission = 'allowAll' | 'byQueue' | 'denyAll';

export interface TagEntry {
  key: string;
  value: string;
}

export interface QueueFormValues {
  type: QueueType;
  name: string;
  contentBasedDeduplication: boolean;
  visibilityTimeout: DurationValue;
  messageRetentionPeriod: DurationValue;
  deliveryDelay: DurationValue;
  maximumMessageSizeKib: string;
  receiveMessageWaitTimeSeconds: string;
  encryptionEnabled: boolean;
  encryptionKeyType: EncryptionKeyType;
  kmsKeyId: string;
  policyMethod: PolicyMethod;
  sendAccess: AccessScope;
  sendPrincipals: string;
  receiveAccess: AccessScope;
  receivePrincipals: string;
  advancedPolicy: string;
  redriveAllowEnabled: boolean;
  redrivePermission: RedrivePermission;
  redriveSourceQueueArns: string[];
  deadLetterQueueEnabled: boolean;
  deadLetterQueueArn: string;
  maxReceiveCount: string;
  tags: TagEntry[];
}

export type QueueFormField =
  | 'name'
  | 'visibilityTimeout'
  | 'messageRetentionPeriod'
  | 'deliveryDelay'
  | 'maximumMessageSize'
  | 'receiveMessageWaitTime'
  | 'kmsKeyId'
  | 'sendPrincipals'
  | 'receivePrincipals'
  | 'advancedPolicy'
  | 'redriveSourceQueueArns'
  | 'deadLetterQueueArn'
  | 'maxReceiveCount';

export interface QueueFormErrors {
  fields: Partial<Record<QueueFormField, string>>;
  /** Error per tag row, by row index. */
  tagKeys: Record<number, string>;
}

/** Account and region of the emulator; both are part of every queue ARN. */
export interface QueueFormContext {
  accountId: string;
  region: string;
}

export const VISIBILITY_TIMEOUT_UNITS: TimeUnit[] = ['seconds', 'minutes', 'hours'];
export const RETENTION_PERIOD_UNITS: TimeUnit[] = ['seconds', 'minutes', 'hours', 'days'];
export const DELIVERY_DELAY_UNITS: TimeUnit[] = ['seconds', 'minutes'];

export const FIFO_SUFFIX = '.fifo';
export const MAX_REDRIVE_SOURCE_QUEUES = 10;
export const DEFAULT_KMS_KEY_ID = 'alias/aws/sqs';

const MAX_QUEUE_NAME_LENGTH = 80;
const QUEUE_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const BYTES_PER_KIBIBYTE = 1024;
const JSON_INDENT_SPACES = 2;
const POLICY_VERSION = '2012-10-17';
const ACCOUNT_ID_PATTERN = /^\d{12}$/;
const IAM_ARN_PATTERN = /^arn:aws[a-z-]*:iam::\d{12}:(root|user\/.+|role\/.+)$/;

const SEND_ACTIONS = ['SQS:SendMessage'];
const RECEIVE_ACTIONS = ['SQS:ChangeMessageVisibility', 'SQS:DeleteMessage', 'SQS:ReceiveMessage'];

const LIMITS = {
  visibilityTimeoutSeconds: { min: 0, max: 43200 },
  retentionPeriodSeconds: { min: 60, max: 1209600 },
  deliveryDelaySeconds: { min: 0, max: 900 },
  maximumMessageSizeKib: { min: 1, max: 1024 },
  receiveWaitTimeSeconds: { min: 0, max: 20 },
  maxReceiveCount: { min: 1, max: 1000 },
};

export const CONSTRAINTS = {
  name:
    'A queue name is case-sensitive and can have up to 80 characters. You can use ' +
    'alphanumeric characters, hyphens (-), and underscores ( _ ).',
  fifoName: `A FIFO queue name must end with the ${FIFO_SUFFIX} suffix.`,
  visibilityTimeout: 'Should be between 0 seconds and 12 hours.',
  messageRetentionPeriod: 'Should be between 1 minute and 14 days.',
  deliveryDelay: 'Should be between 0 seconds and 15 minutes.',
  maximumMessageSize: 'Should be between 1 KiB and 1024 KiB.',
  receiveMessageWaitTime: 'Should be between 0 and 20 seconds.',
  maxReceiveCount: 'Should be between 1 and 1000.',
};

export function createDefaultValues(): QueueFormValues {
  return {
    type: 'Standard',
    name: '',
    contentBasedDeduplication: false,
    visibilityTimeout: { amount: '30', unit: 'seconds' },
    messageRetentionPeriod: { amount: '4', unit: 'days' },
    deliveryDelay: { amount: '0', unit: 'seconds' },
    maximumMessageSizeKib: '1024',
    receiveMessageWaitTimeSeconds: '0',
    encryptionEnabled: true,
    encryptionKeyType: 'sse-sqs',
    kmsKeyId: DEFAULT_KMS_KEY_ID,
    policyMethod: 'basic',
    sendAccess: 'owner',
    sendPrincipals: '',
    receiveAccess: 'owner',
    receivePrincipals: '',
    advancedPolicy: '',
    redriveAllowEnabled: false,
    redrivePermission: 'allowAll',
    redriveSourceQueueArns: [],
    deadLetterQueueEnabled: false,
    deadLetterQueueArn: '',
    maxReceiveCount: '10',
    tags: [],
  };
}

export function buildQueueArn(context: QueueFormContext, queueName: string): string {
  return `arn:aws:sqs:${context.region}:${context.accountId}:${queueName}`;
}

export function parsePrincipals(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((principal) => principal.trim())
    .filter((principal) => principal !== '');
}

function isValidPrincipal(principal: string): boolean {
  return ACCOUNT_ID_PATTERN.test(principal) || IAM_ARN_PATTERN.test(principal);
}

interface PolicyStatement {
  Sid: string;
  Effect: 'Allow';
  Principal: { AWS: string | string[] };
  Action: string[];
  Resource: string;
}

/** The policy the "Basic" method generates from the two access choices. */
export function buildBasicPolicy(values: QueueFormValues, context: QueueFormContext): object {
  const resource = buildQueueArn(context, values.name);
  const statements: PolicyStatement[] = [
    {
      Sid: '__owner_statement',
      Effect: 'Allow',
      Principal: { AWS: context.accountId },
      Action: ['SQS:*'],
      Resource: resource,
    },
  ];
  if (values.sendAccess === 'specified') {
    statements.push({
      Sid: '__sender_statement',
      Effect: 'Allow',
      Principal: { AWS: parsePrincipals(values.sendPrincipals) },
      Action: SEND_ACTIONS,
      Resource: resource,
    });
  }
  if (values.receiveAccess === 'specified') {
    statements.push({
      Sid: '__receiver_statement',
      Effect: 'Allow',
      Principal: { AWS: parsePrincipals(values.receivePrincipals) },
      Action: RECEIVE_ACTIONS,
      Resource: resource,
    });
  }
  return { Version: POLICY_VERSION, Id: '__default_policy_ID', Statement: statements };
}

export function formatPolicy(policy: object): string {
  return JSON.stringify(policy, null, JSON_INDENT_SPACES);
}

function parseJsonObject(text: string | undefined): Record<string, unknown> | null {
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

function attributeSeconds(value: string | undefined, fallback: DurationValue): number {
  const seconds = value === undefined ? null : parseWholeNumber(value);
  return seconds ?? durationToSeconds(fallback) ?? 0;
}

function isRedrivePermission(value: unknown): value is RedrivePermission {
  return value === 'allowAll' || value === 'byQueue' || value === 'denyAll';
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

/** Prefills the edit form from the raw SQS attributes of an existing queue. */
export function valuesFromQueue(queue: QueueDetail, context: QueueFormContext): QueueFormValues {
  const defaults = createDefaultValues();
  const { attributes } = queue;
  const maximumMessageSizeBytes = parseWholeNumber(attributes.MaximumMessageSize ?? '');
  const redrivePolicy = parseJsonObject(attributes.RedrivePolicy);
  const redriveAllowPolicy = parseJsonObject(attributes.RedriveAllowPolicy);
  const kmsKeyId = attributes.KmsMasterKeyId ?? '';

  const values: QueueFormValues = {
    ...defaults,
    type: queue.type,
    name: queue.name,
    contentBasedDeduplication: attributes.ContentBasedDeduplication === 'true',
    visibilityTimeout: secondsToDuration(
      attributeSeconds(attributes.VisibilityTimeout, defaults.visibilityTimeout),
      VISIBILITY_TIMEOUT_UNITS,
    ),
    messageRetentionPeriod: secondsToDuration(
      attributeSeconds(attributes.MessageRetentionPeriod, defaults.messageRetentionPeriod),
      RETENTION_PERIOD_UNITS,
    ),
    deliveryDelay: secondsToDuration(
      attributeSeconds(attributes.DelaySeconds, defaults.deliveryDelay),
      DELIVERY_DELAY_UNITS,
    ),
    maximumMessageSizeKib:
      maximumMessageSizeBytes === null
        ? defaults.maximumMessageSizeKib
        : String(maximumMessageSizeBytes / BYTES_PER_KIBIBYTE),
    receiveMessageWaitTimeSeconds:
      attributes.ReceiveMessageWaitTimeSeconds ?? defaults.receiveMessageWaitTimeSeconds,
    encryptionEnabled: kmsKeyId !== '' || attributes.SqsManagedSseEnabled === 'true',
    encryptionKeyType: kmsKeyId !== '' ? 'sse-kms' : 'sse-sqs',
    kmsKeyId: kmsKeyId || defaults.kmsKeyId,
    redriveAllowEnabled: redriveAllowPolicy !== null,
    redrivePermission: isRedrivePermission(redriveAllowPolicy?.redrivePermission)
      ? redriveAllowPolicy.redrivePermission
      : defaults.redrivePermission,
    redriveSourceQueueArns: isStringArray(redriveAllowPolicy?.sourceQueueArns)
      ? redriveAllowPolicy.sourceQueueArns
      : [],
    deadLetterQueueEnabled: redrivePolicy !== null,
    deadLetterQueueArn:
      typeof redrivePolicy?.deadLetterTargetArn === 'string'
        ? redrivePolicy.deadLetterTargetArn
        : '',
    maxReceiveCount:
      redrivePolicy?.maxReceiveCount === undefined
        ? defaults.maxReceiveCount
        : String(redrivePolicy.maxReceiveCount),
    tags: fromTagMap(editableTags(queue.tags)),
  };

  // A stored policy can only be shown in the Basic controls when it is exactly the policy
  // those controls generate; anything else is edited as JSON.
  const storedPolicy = parseJsonObject(attributes.Policy);
  // SQS stores an account ID principal as that account's root ARN.
  const rootArn = `arn:aws:iam::${context.accountId}:root`;
  const isOwnerOnlyPolicy =
    storedPolicy === null ||
    JSON.stringify(storedPolicy).replaceAll(rootArn, context.accountId) ===
      JSON.stringify(buildBasicPolicy(values, context));
  return isOwnerOnlyPolicy
    ? values
    : { ...values, policyMethod: 'advanced', advancedPolicy: formatPolicy(storedPolicy) };
}

/** The CLI can set any number of bytes, so a part of a KiB is valid when it is whole bytes. */
function parseKibibytes(text: string): number | null {
  const kibibytes = Number(text.trim() || Number.NaN);
  return Number.isInteger(kibibytes * BYTES_PER_KIBIBYTE) ? kibibytes : null;
}

function isWithin(value: number | null, limits: { min: number; max: number }): boolean {
  return value !== null && value >= limits.min && value <= limits.max;
}

function validateName(values: QueueFormValues): string | undefined {
  const name = values.name.trim();
  if (name === '') {
    return 'Queue name is required.';
  }
  if (name.length > MAX_QUEUE_NAME_LENGTH) {
    return `A queue name can have up to ${MAX_QUEUE_NAME_LENGTH} characters.`;
  }
  const isFifo = values.type === 'FIFO';
  if (isFifo && !name.endsWith(FIFO_SUFFIX)) {
    return CONSTRAINTS.fifoName;
  }
  const baseName = isFifo ? name.slice(0, -FIFO_SUFFIX.length) : name;
  if (!QUEUE_NAME_PATTERN.test(baseName)) {
    return (
      'A queue name can contain only alphanumeric characters, hyphens (-), and ' +
      'underscores (_).'
    );
  }
  return undefined;
}

function validatePrincipals(scope: AccessScope, text: string): string | undefined {
  if (scope === 'owner') {
    return undefined;
  }
  const principals = parsePrincipals(text);
  if (principals.length === 0) {
    return 'Enter at least one AWS account ID, IAM user ARN or IAM role ARN.';
  }
  const invalidPrincipal = principals.find((principal) => !isValidPrincipal(principal));
  return invalidPrincipal
    ? `"${invalidPrincipal}" is not a 12-digit account ID or an IAM user or role ARN.`
    : undefined;
}

function validateTagKeys(tags: TagEntry[]): Record<number, string> {
  const errors: Record<number, string> = {};
  const seenKeys = new Set<string>();
  tags.forEach((tag, index) => {
    const key = tag.key.trim();
    if (key === '') {
      errors[index] = 'Tag key is required.';
    } else if (seenKeys.has(key)) {
      errors[index] = 'Tag keys must be unique.';
    }
    seenKeys.add(key);
  });
  return errors;
}

export function validateQueueForm(values: QueueFormValues, mode: QueueFormMode): QueueFormErrors {
  const fields: QueueFormErrors['fields'] = {};

  if (mode === 'create') {
    fields.name = validateName(values);
  }
  if (!isWithin(durationToSeconds(values.visibilityTimeout), LIMITS.visibilityTimeoutSeconds)) {
    fields.visibilityTimeout = CONSTRAINTS.visibilityTimeout;
  }
  if (!isWithin(durationToSeconds(values.messageRetentionPeriod), LIMITS.retentionPeriodSeconds)) {
    fields.messageRetentionPeriod = CONSTRAINTS.messageRetentionPeriod;
  }
  if (!isWithin(durationToSeconds(values.deliveryDelay), LIMITS.deliveryDelaySeconds)) {
    fields.deliveryDelay = CONSTRAINTS.deliveryDelay;
  }
  if (!isWithin(parseKibibytes(values.maximumMessageSizeKib), LIMITS.maximumMessageSizeKib)) {
    fields.maximumMessageSize = CONSTRAINTS.maximumMessageSize;
  }
  if (
    !isWithin(parseWholeNumber(values.receiveMessageWaitTimeSeconds), LIMITS.receiveWaitTimeSeconds)
  ) {
    fields.receiveMessageWaitTime = CONSTRAINTS.receiveMessageWaitTime;
  }
  if (
    values.encryptionEnabled &&
    values.encryptionKeyType === 'sse-kms' &&
    values.kmsKeyId.trim() === ''
  ) {
    fields.kmsKeyId = 'KMS key is required.';
  }
  if (values.policyMethod === 'basic') {
    fields.sendPrincipals = validatePrincipals(values.sendAccess, values.sendPrincipals);
    fields.receivePrincipals = validatePrincipals(values.receiveAccess, values.receivePrincipals);
  } else if (parseJsonObject(values.advancedPolicy) === null) {
    fields.advancedPolicy = 'The access policy must be a valid JSON object.';
  }
  if (values.redriveAllowEnabled && values.redrivePermission === 'byQueue') {
    const sourceQueueCount = values.redriveSourceQueueArns.length;
    if (sourceQueueCount === 0) {
      fields.redriveSourceQueueArns = 'Choose at least one source queue.';
    } else if (sourceQueueCount > MAX_REDRIVE_SOURCE_QUEUES) {
      fields.redriveSourceQueueArns = `Choose up to ${MAX_REDRIVE_SOURCE_QUEUES} source queues.`;
    }
  }
  if (values.deadLetterQueueEnabled) {
    if (values.deadLetterQueueArn === '') {
      fields.deadLetterQueueArn = 'Choose a dead-letter queue.';
    }
    if (!isWithin(parseWholeNumber(values.maxReceiveCount), LIMITS.maxReceiveCount)) {
      fields.maxReceiveCount = CONSTRAINTS.maxReceiveCount;
    }
  }

  const definedFields = Object.fromEntries(
    Object.entries(fields).filter(([, message]) => message !== undefined),
  );
  return { fields: definedFields, tagKeys: validateTagKeys(values.tags) };
}

export function hasErrors(errors: QueueFormErrors): boolean {
  return Object.keys(errors.fields).length > 0 || Object.keys(errors.tagKeys).length > 0;
}

function buildEncryptionAttributes(
  values: QueueFormValues,
  original: Record<string, string>,
): Record<string, string> {
  if (values.encryptionEnabled && values.encryptionKeyType === 'sse-kms') {
    return { KmsMasterKeyId: values.kmsKeyId.trim() };
  }
  return {
    SqsManagedSseEnabled: String(values.encryptionEnabled),
    // SQS keeps a KMS key until it is cleared with an empty value.
    ...(original.KmsMasterKeyId ? { KmsMasterKeyId: '' } : {}),
  };
}

/** Emits the JSON attribute when enabled, or an empty value to clear one that was stored. */
function optionalJsonAttribute(
  attributeName: string,
  value: object | null,
  original: Record<string, string>,
): Record<string, string> {
  if (value !== null) {
    return { [attributeName]: JSON.stringify(value) };
  }
  return original[attributeName] ? { [attributeName]: '' } : {};
}

/**
 * Converts valid form values to raw SQS attributes. Pass the queue's current attributes when
 * editing so settings that were switched off are cleared.
 */
export function buildQueueAttributes(
  values: QueueFormValues,
  mode: QueueFormMode,
  context: QueueFormContext,
  original: Record<string, string> = {},
): Record<string, string> {
  const isFifo = values.type === 'FIFO';
  const policy =
    values.policyMethod === 'basic'
      ? JSON.stringify(buildBasicPolicy(values, context))
      : JSON.stringify(JSON.parse(values.advancedPolicy));
  const redriveAllowPolicy = values.redriveAllowEnabled
    ? {
        redrivePermission: values.redrivePermission,
        ...(values.redrivePermission === 'byQueue'
          ? { sourceQueueArns: values.redriveSourceQueueArns }
          : {}),
      }
    : null;
  const redrivePolicy = values.deadLetterQueueEnabled
    ? {
        deadLetterTargetArn: values.deadLetterQueueArn,
        maxReceiveCount: Number(values.maxReceiveCount),
      }
    : null;

  return {
    ...(isFifo && mode === 'create' ? { FifoQueue: 'true' } : {}),
    ...(isFifo ? { ContentBasedDeduplication: String(values.contentBasedDeduplication) } : {}),
    VisibilityTimeout: String(durationToSeconds(values.visibilityTimeout)),
    MessageRetentionPeriod: String(durationToSeconds(values.messageRetentionPeriod)),
    DelaySeconds: String(durationToSeconds(values.deliveryDelay)),
    MaximumMessageSize: String(Number(values.maximumMessageSizeKib) * BYTES_PER_KIBIBYTE),
    ReceiveMessageWaitTimeSeconds: values.receiveMessageWaitTimeSeconds.trim(),
    ...buildEncryptionAttributes(values, original),
    Policy: policy,
    ...optionalJsonAttribute('RedriveAllowPolicy', redriveAllowPolicy, original),
    ...optionalJsonAttribute('RedrivePolicy', redrivePolicy, original),
  };
}

export function buildTags(tags: TagEntry[]): Record<string, string> {
  return Object.fromEntries(tags.map((tag) => [tag.key.trim(), tag.value]));
}

/** The attributes that the user changed since the form was opened: SQS keeps the others. */
export function buildAttributeChanges(
  initialValues: QueueFormValues,
  values: QueueFormValues,
  context: QueueFormContext,
  original: Record<string, string>,
): Record<string, string> {
  const current = buildQueueAttributes(values, 'edit', context, original);
  const initial = buildQueueAttributes(initialValues, 'edit', context, original);
  return Object.fromEntries(
    Object.entries(current).filter(([attributeName, value]) => initial[attributeName] !== value),
  );
}
