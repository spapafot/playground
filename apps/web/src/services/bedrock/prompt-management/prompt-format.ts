import type { PromptCaching } from '../catalog/catalog-types';

export const OTHER_CONTENT_TEXT =
  'The messages hold content other than text, such as images or cache points. Playground shows only the text and cannot change these messages.';

interface CachingOption {
  value: PromptCaching;
  label: string;
}

export const CACHING_OPTIONS: readonly CachingOption[] = [
  { value: 'NONE', label: 'None' },
  { value: 'TOOLS', label: 'Tools' },
  { value: 'SYSTEM', label: 'Tools + System instructions' },
  { value: 'MESSAGES', label: 'Tools + System instructions + Messages' },
];

const MODEL_VERSION = /-v(\d+)(?::(\d+))?/;

export function cachingLabel(caching: PromptCaching): string {
  return CACHING_OPTIONS.find((option) => option.value === caching)?.label ?? caching;
}

export function roleLabel(role: string): string {
  return role === 'assistant' ? 'Assistant' : 'User';
}

/** "1.0" for a model ID that ends in "-v1:0". Not every model ID has a version. */
export function modelVersion(modelId: string): string | null {
  const [, major, minor = '0'] = MODEL_VERSION.exec(modelId) ?? [];
  return major === undefined ? null : `${major}.${minor}`;
}
