import type { EncryptionType, TagMutability } from '../ecr-types';

export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 256;
export const MAX_EXCLUSION_FILTERS = 5;
export const AWS_MANAGED_KEY = 'aws/ecr';
const AWS_MANAGED_KEY_ALIAS = `alias/${AWS_MANAGED_KEY}`;
const MAX_FILTER_LENGTH = 128;
const MAX_FILTER_WILDCARDS = 2;
// AWS's pattern: lowercase path components separated by "/", each joined by ".", "_", "__" or "-"
const NAME_PATTERN =
  /^[a-z0-9]+(?:(?:\.|_|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:\.|_|__|-+)[a-z0-9]+)*)*$/;
const STARTS_WITH_LETTER = /^[a-z]/;
// The ARN of a key or an alias, an alias, or a key ID
const KMS_KEY_PATTERN =
  /^(?:arn:aws(?:-\w+)*:kms:[\w-]+:\d{12}:(?:key|alias)\/\S+|alias\/\S+|(?:mrk-)?[0-9a-f-]{32,36})$/;
const FILTER_PATTERN = /^[A-Za-z0-9._*-]+$/;

export interface TagMutabilityValues {
  tagMutability: TagMutability;
  /** Filters added with "Add filter". */
  exclusionFilters: string[];
  /** What the filter field holds and has not been added yet. */
  exclusionDraft: string;
}

export interface EncryptionValues {
  encryptionType: EncryptionType;
  /** A key ARN, ID or alias. */
  kmsKey: string;
}

export interface RepositoryFormValues extends TagMutabilityValues, EncryptionValues {
  name: string;
  scanOnPush: boolean;
}

export function createDefaultValues(): RepositoryFormValues {
  return {
    name: '',
    tagMutability: 'MUTABLE',
    exclusionFilters: [],
    exclusionDraft: '',
    encryptionType: 'AES256',
    kmsKey: AWS_MANAGED_KEY_ALIAS,
    scanOnPush: false,
  };
}

/** The console's constraint text under the name, with the live character count. */
export function nameConstraintText(name: string): string {
  return `${name.length} out of ${MAX_NAME_LENGTH} characters maximum (${MIN_NAME_LENGTH} minimum). The name must start with a letter and can only contain lowercase letters, numbers, and special characters ._-/.`;
}

export function validateRepositoryName(name: string): string | null {
  if (name.length === 0) return 'Enter a repository name.';
  if (name.length < MIN_NAME_LENGTH)
    return `The name must be at least ${MIN_NAME_LENGTH} characters.`;
  if (name.length > MAX_NAME_LENGTH)
    return `The name can be at most ${MAX_NAME_LENGTH} characters.`;
  if (!STARTS_WITH_LETTER.test(name)) return 'The name must start with a lowercase letter.';
  if (!NAME_PATTERN.test(name)) {
    return 'Use lowercase letters and numbers, separated by single ".", "_", "-" or "/" characters.';
  }
  return null;
}

export function validateExclusionFilter(rawFilter: string): string | null {
  const filter = rawFilter.trim();
  if (filter.length === 0) return null;
  if (filter.length > MAX_FILTER_LENGTH) {
    return `A filter can be at most ${MAX_FILTER_LENGTH} characters.`;
  }
  if (!FILTER_PATTERN.test(filter)) {
    return 'Filters must only contain letters, numbers, and special characters (._*-).';
  }
  if ((filter.match(/\*/g) ?? []).length > MAX_FILTER_WILDCARDS) {
    return `A filter can have at most ${MAX_FILTER_WILDCARDS} wildcards (*).`;
  }
  return null;
}

/** Why the filter field cannot be added to the list, or null when it can (or is empty). */
export function validateExclusionDraft(values: TagMutabilityValues): string | null {
  const draft = values.exclusionDraft.trim();
  if (draft.length === 0) return null;
  const error = validateExclusionFilter(draft);
  if (error) return error;
  if (values.exclusionFilters.includes(draft)) return 'This filter is already in the list.';
  if (values.exclusionFilters.length >= MAX_EXCLUSION_FILTERS) {
    return `You can add up to ${MAX_EXCLUSION_FILTERS} filters.`;
  }
  return null;
}

export function usesKmsKey({ encryptionType }: Pick<EncryptionValues, 'encryptionType'>): boolean {
  return encryptionType !== 'AES256';
}

export function validateKmsKey(values: EncryptionValues): string | null {
  if (!usesKmsKey(values)) return null;
  const key = values.kmsKey.trim();
  if (key.length === 0) return 'Choose a key or enter its ARN or alias.';
  return KMS_KEY_PATTERN.test(key)
    ? null
    : 'Enter a key ARN, key ID or alias, such as alias/my-key.';
}

export function kmsKeyToSend(values: EncryptionValues): string | undefined {
  return usesKmsKey(values) ? values.kmsKey.trim() : undefined;
}

/** The filters to send: the added ones, plus a filter typed but not added yet. */
export function filtersToSend(values: TagMutabilityValues): string[] {
  const draft = values.exclusionDraft.trim();
  return draft ? [...values.exclusionFilters, draft] : [...values.exclusionFilters];
}
