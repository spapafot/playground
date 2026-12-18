import { EMPTY_VALUE } from '../../../config';

const BUCKET_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const INDEX_NAME_PATTERN = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;

export const DISTANCE_METRIC_NAMES: Record<string, string> = {
  cosine: 'Cosine',
  euclidean: 'Euclidean',
};

export const INDEX_MODE_NAMES: Record<string, string> = {
  ENHANCED: 'Enhanced',
  CLASSIC: 'Classic',
};

export const LANGUAGE_NAMES: Record<string, string> = {
  de: 'German',
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  it: 'Italian',
  ja: 'Japanese',
  ko: 'Korean',
  nl: 'Dutch',
  pt: 'Portuguese',
  zh: 'Chinese',
};

/** Null is the analyzer that treats text the same in every language. */
export function formatLanguage(language: string | null): string {
  return language === null ? 'Language neutral' : (LANGUAGE_NAMES[language] ?? language);
}

export function vectorBucketNameError(name: string): string | undefined {
  if (!name) return 'Enter a vector bucket name.';
  return BUCKET_NAME_PATTERN.test(name)
    ? undefined
    : 'Use 3 to 63 lowercase letters, numbers and hyphens. The name must begin and end with a ' +
        'letter or a number.';
}

export function vectorIndexNameError(name: string): string | undefined {
  if (!name) return 'Enter a vector index name.';
  return INDEX_NAME_PATTERN.test(name)
    ? undefined
    : 'Use 3 to 63 lowercase letters, numbers, hyphens and dots. The name must begin and end ' +
        'with a letter or a number.';
}

type Parsed<Value> = { value: Value; error?: undefined } | { value?: undefined; error: string };

/** Reads "[0.1, 0.2]" or "0.1, 0.2" and checks the number of values. */
export function parseVector(text: string, dimension: number | null): Parsed<number[]> {
  const inner = text.trim().replace(/^\[/, '').replace(/\]$/, '').trim();
  if (!inner) return { error: 'Enter the numbers of the vector.' };
  const parts = inner.split(/[\s,]+/).filter(Boolean);
  const value = parts.map(Number);
  if (!value.every(Number.isFinite)) return { error: 'Enter numbers separated by commas.' };
  if (dimension !== null && value.length !== dimension) {
    return { error: `The index needs ${dimension} numbers. You entered ${value.length}.` };
  }
  return { value };
}

/** Reads a JSON object. Empty text means none was entered. */
export function parseJsonObject(text: string): Parsed<Record<string, unknown> | null> {
  if (!text.trim()) return { value: null };
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return { value: value as Record<string, unknown> };
    }
  } catch {
    // Falls through to the same message as for other JSON values
  }
  return { error: 'Enter a JSON object, for example {"genre": "drama"}.' };
}

/** Metadata on one line. A vector without metadata comes back with an empty object. */
export function formatMetadata(metadata: unknown): string {
  const isEmpty =
    metadata === null || (typeof metadata === 'object' && Object.keys(metadata).length === 0);
  return isEmpty ? EMPTY_VALUE : JSON.stringify(metadata);
}
