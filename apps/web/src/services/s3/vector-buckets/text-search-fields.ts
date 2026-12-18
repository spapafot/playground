import { TEXT_SEARCH_LANGUAGES, type TextSearchFieldInput } from './vector-buckets-types';
import { formatLanguage } from './vector-text';

/** The form value of the language select; S3 takes no language for the neutral analyzer. */
export const NEUTRAL_LANGUAGE = 'none';

export const LANGUAGE_OPTIONS = [
  { value: NEUTRAL_LANGUAGE, label: formatLanguage(null) },
  ...TEXT_SEARCH_LANGUAGES.map((language) => ({
    value: language,
    label: formatLanguage(language),
  })),
];

export function toLanguage(value: string | undefined): TextSearchFieldInput['language'] {
  return TEXT_SEARCH_LANGUAGES.find((language) => language === value) ?? null;
}

/** One error per field, for an empty or a repeated metadata key. */
export function textSearchFieldErrors(
  fields: TextSearchFieldInput[],
  takenKeys: string[] = [],
): (string | undefined)[] {
  return fields.map(({ metadataKey }, position) => {
    const key = metadataKey.trim();
    if (!key) return 'Enter a metadata key.';
    const isRepeated = fields.findIndex((field) => field.metadataKey.trim() === key) !== position;
    if (isRepeated || takenKeys.includes(key)) return 'This metadata key is already searchable.';
    return undefined;
  });
}
