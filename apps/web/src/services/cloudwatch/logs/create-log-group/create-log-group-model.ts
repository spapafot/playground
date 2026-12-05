import { type TagDraft, toTagMap, validateTags } from '../../../../utils/tags';
import { NEVER_EXPIRE_VALUE, optionValueToRetention } from '../logs-format';
import type { CreateLogGroupInput, LogGroupClass } from '../logs-types';

const MAX_NAME_LENGTH = 512;
/** The pattern CreateLogGroup enforces. */
const NAME_CHARACTERS = /^[.\-_/#A-Za-z0-9]+$/;

export interface CreateLogGroupValues {
  name: string;
  /** A retention Select value: "never" or a number of days. */
  retention: string;
  logGroupClass: LogGroupClass;
  kmsKeyId: string;
  deletionProtection: boolean;
  tags: TagDraft[];
}

export interface CreateLogGroupErrors {
  name?: string;
  tagKeys: Record<number, string>;
}

export function createDefaultLogGroupValues(): CreateLogGroupValues {
  return {
    name: '',
    retention: NEVER_EXPIRE_VALUE,
    logGroupClass: 'STANDARD',
    kmsKeyId: '',
    deletionProtection: false,
    tags: [],
  };
}

function validateName(name: string): string | undefined {
  if (!name) return 'Enter a log group name.';
  if (name.length > MAX_NAME_LENGTH) {
    return `Log group names can have up to ${MAX_NAME_LENGTH} characters.`;
  }
  if (!NAME_CHARACTERS.test(name)) {
    return (
      'Log group names can only contain a-z, A-Z, 0-9, periods (.), hyphens (-), ' +
      'underscores (_), forward slashes (/) and number signs (#).'
    );
  }
  return undefined;
}

function toKeyErrors(messages: Array<string | null>): Record<number, string> {
  return Object.fromEntries(
    messages.flatMap((message, index) => (message ? [[index, message] as const] : [])),
  );
}

export function validateCreateLogGroup(values: CreateLogGroupValues): CreateLogGroupErrors {
  return {
    name: validateName(values.name.trim()),
    tagKeys: toKeyErrors(validateTags(values.tags)),
  };
}

export function hasCreateLogGroupErrors(values: CreateLogGroupValues): boolean {
  const errors = validateCreateLogGroup(values);
  return errors.name !== undefined || Object.keys(errors.tagKeys).length > 0;
}

export function buildCreateLogGroupInput(values: CreateLogGroupValues): CreateLogGroupInput {
  const tags = toTagMap(values.tags);
  const kmsKeyId = values.kmsKeyId.trim();
  return {
    name: values.name.trim(),
    retentionInDays: optionValueToRetention(values.retention),
    logGroupClass: values.logGroupClass,
    ...(kmsKeyId ? { kmsKeyId } : {}),
    deletionProtection: values.deletionProtection,
    ...(Object.keys(tags).length > 0 ? { tags } : {}),
  };
}
