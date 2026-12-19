import { type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import type { CreateApiKeyInput } from './api-keys-types';

const MAX_NAME_LENGTH = 1024;
const MAX_DESCRIPTION_LENGTH = 1024;
/** API Gateway takes key values of 20 to 128 characters. */
export const MIN_KEY_VALUE_LENGTH = 20;
const MAX_KEY_VALUE_LENGTH = 128;
// Printable ASCII without spaces
const KEY_VALUE_PATTERN = /^[\x21-\x7e]+$/;

export type KeyValueMode = 'auto' | 'custom';

export interface ApiKeyFormValues {
  name: string;
  description: string;
  valueMode: KeyValueMode;
  value: string;
  tags: TagDraft[];
}

export interface ApiKeyFormErrors {
  name?: string;
  description?: string;
  value?: string;
  tags: Array<string | null>;
}

export function createDefaultApiKeyValues(): ApiKeyFormValues {
  return { name: '', description: '', valueMode: 'auto', value: '', tags: [] };
}

export function validateApiKeyName(name: string): string | undefined {
  if (!name.trim()) return 'Enter a name.';
  if (name.trim().length > MAX_NAME_LENGTH) {
    return `The name can have up to ${MAX_NAME_LENGTH} characters.`;
  }
  return undefined;
}

export function validateApiKeyDescription(description: string): string | undefined {
  return description.length > MAX_DESCRIPTION_LENGTH
    ? `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
    : undefined;
}

export function validateApiKeyValue(value: string): string | undefined {
  if (value.length < MIN_KEY_VALUE_LENGTH) {
    return `Enter at least ${MIN_KEY_VALUE_LENGTH} characters.`;
  }
  if (value.length > MAX_KEY_VALUE_LENGTH) {
    return `The API key can have up to ${MAX_KEY_VALUE_LENGTH} characters.`;
  }
  if (!KEY_VALUE_PATTERN.test(value)) return 'Use printable characters without spaces.';
  return undefined;
}

export function validateApiKey(values: ApiKeyFormValues): ApiKeyFormErrors {
  return {
    name: validateApiKeyName(values.name),
    description: validateApiKeyDescription(values.description),
    value: values.valueMode === 'custom' ? validateApiKeyValue(values.value) : undefined,
    tags: validateTags(values.tags),
  };
}

export function hasApiKeyErrors(errors: ApiKeyFormErrors): boolean {
  return Boolean(
    errors.name ||
    errors.description ||
    errors.value ||
    errors.tags.some((message) => message !== null),
  );
}

export function buildCreateApiKeyInput(values: ApiKeyFormValues): CreateApiKeyInput {
  return {
    name: values.name.trim(),
    description: values.description,
    enabled: true,
    value: values.valueMode === 'custom' ? values.value : undefined,
    tags: toTagMap(values.tags),
  };
}
