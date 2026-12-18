import type { ObjectDetail } from '../s3-types';

export interface ObjectMetadata {
  /** By header name, for example Cache-Control. */
  system: Record<string, string>;
  /** Without the "x-amz-meta-" prefix. */
  user: Record<string, string>;
}

export type MetadataType = 'system' | 'user';

/** A metadata row while it is edited. */
export interface MetadataDraft {
  type: MetadataType;
  key: string;
  value: string;
}

export interface MetadataError {
  key?: string;
  value?: string;
}

export const USER_METADATA_PREFIX = 'x-amz-meta-';

export const METADATA_TYPE_LABELS: Record<MetadataType, string> = {
  system: 'System defined',
  user: 'User defined',
};

export const EXPIRES_HEADER = 'Expires';

/** The system-defined metadata S3 lets users change. */
export const SYSTEM_METADATA_KEYS = [
  'Cache-Control',
  'Content-Disposition',
  'Content-Encoding',
  'Content-Language',
  'Content-Type',
  EXPIRES_HEADER,
  'x-amz-website-redirect-location',
];

export const NEW_METADATA: MetadataDraft = { type: 'system', key: '', value: '' };

const HEADER_NAME = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;
const PRINTABLE_ASCII = /^[\x20-\x7e]*$/;

/** Users may type a key with or without its prefix. */
function toUserKey(key: string): string {
  const trimmed = key.trim().toLowerCase();
  return trimmed.startsWith(USER_METADATA_PREFIX)
    ? trimmed.slice(USER_METADATA_PREFIX.length)
    : trimmed;
}

function toStoredKey({ type, key }: MetadataDraft): string {
  return type === 'user' ? toUserKey(key) : key;
}

export function toMetadataDrafts(object: ObjectDetail): MetadataDraft[] {
  return [
    ...Object.entries(object.systemMetadata).map(([key, value]) => ({
      type: 'system' as const,
      key,
      value,
    })),
    ...Object.entries(object.metadata).map(([key, value]) => ({
      type: 'user' as const,
      key,
      value,
    })),
  ];
}

export function toObjectMetadata(drafts: MetadataDraft[]): ObjectMetadata {
  const metadata: ObjectMetadata = { system: {}, user: {} };
  for (const draft of drafts) {
    metadata[draft.type][toStoredKey(draft)] = draft.value.trim();
  }
  return metadata;
}

function getKeyError(drafts: MetadataDraft[], index: number): string | undefined {
  const draft = drafts[index] as MetadataDraft;
  const key = toStoredKey(draft);
  if (!key) return draft.type === 'system' ? 'Choose a key.' : 'Enter a key.';
  if (!HEADER_NAME.test(key)) return 'Use letters, numbers and hyphens, without spaces.';
  const isRepeated = drafts
    .slice(0, index)
    .some((other) => other.type === draft.type && toStoredKey(other) === key);
  return isRepeated ? 'Metadata keys must be unique.' : undefined;
}

function getValueError({ type, key, value }: MetadataDraft): string | undefined {
  if (!value.trim()) return 'Enter a value.';
  if (!PRINTABLE_ASCII.test(value)) return 'Use US-ASCII characters only.';
  const isDate = !Number.isNaN(Date.parse(value));
  return type === 'system' && key === EXPIRES_HEADER && !isDate ? 'Enter a date.' : undefined;
}

/** One entry per row, empty when the row is valid. */
export function getMetadataErrors(drafts: MetadataDraft[]): MetadataError[] {
  return drafts.map((draft, index) => ({
    key: getKeyError(drafts, index),
    value: getValueError(draft),
  }));
}

export function hasMetadataErrors(drafts: MetadataDraft[]): boolean {
  return getMetadataErrors(drafts).some((error) => error.key || error.value);
}
