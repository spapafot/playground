import { EMPTY_VALUE } from '../../../config';
import {
  RESERVED_BUCKET_PREFIXES,
  reservedAffixError,
} from '../create-bucket/bucket-name-validation';
import type { TableStorageClass } from './table-buckets-types';

const BUCKET_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const IDENTIFIER_PATTERN = /^[a-z0-9][a-z0-9_]{0,254}$/;
/** S3 Tables keeps names that start with "aws" for its own buckets and namespaces. */
const RESERVED_AWS_PREFIX = 'aws';
const RESERVED_TABLE_BUCKET_SUFFIXES = ['-s3alias', '--ol-s3', '--x-s3', '--table-s3'];

export const STORAGE_CLASS_NAMES: Record<TableStorageClass, string> = {
  STANDARD: 'Standard',
  INTELLIGENT_TIERING: 'Intelligent-Tiering',
};

export const COMPACTION_STRATEGY_OPTIONS = [
  { value: 'auto', label: 'Auto', description: 'S3 chooses from the sort order of the table.' },
  { value: 'binpack', label: 'Binpack', description: 'Combines small files into larger ones.' },
  { value: 'sort', label: 'Sort', description: 'Needs a sort order in the table metadata.' },
  { value: 'z-order', label: 'Z-order', description: 'Needs a sort order in the table metadata.' },
];

export function tableBucketNameError(name: string): string | undefined {
  if (!name) return 'Enter a table bucket name.';
  if (!BUCKET_NAME_PATTERN.test(name)) {
    return (
      'Use 3 to 63 lowercase letters, numbers and hyphens. The name must begin and end with a ' +
      'letter or a number.'
    );
  }
  const reserved = reservedAffixError('Table bucket name', name, {
    prefixes: [...RESERVED_BUCKET_PREFIXES, RESERVED_AWS_PREFIX],
    suffixes: RESERVED_TABLE_BUCKET_SUFFIXES,
  });
  return reserved ?? undefined;
}

/** Checks the name of a namespace or a table, which follow the same rule. */
export function identifierError(resourceType: string, name: string): string | undefined {
  if (!name) return `Enter a ${resourceType} name.`;
  if (!IDENTIFIER_PATTERN.test(name)) {
    return (
      'Use up to 255 lowercase letters, numbers and underscores, starting with a letter or a ' +
      'number.'
    );
  }
  if (resourceType === 'namespace' && name.startsWith(RESERVED_AWS_PREFIX)) {
    return `Namespace name must not start with "${RESERVED_AWS_PREFIX}".`;
  }
  return undefined;
}

export function formatTableStorageClass(storageClass: string | null): string {
  if (!storageClass) return EMPTY_VALUE;
  return STORAGE_CLASS_NAMES[storageClass as TableStorageClass] ?? storageClass;
}

export function formatCompactionStrategy(strategy: string | null): string {
  if (!strategy) return EMPTY_VALUE;
  return COMPACTION_STRATEGY_OPTIONS.find(({ value }) => value === strategy)?.label ?? strategy;
}
