import { EMPTY_VALUE } from '../../config';
import type { ImageSummary, RepositorySummary } from './ecr-types';

const BYTES_PER_MEGABYTE = 1024 * 1024;
const SIZE_DECIMALS = 2;
const MINUTES_PER_HOUR = 60;
const SHORT_DIGEST_LENGTH = 12;
const DIGEST_PREFIX = 'sha256:';

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: '2-digit',
});

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** The ECR console's offset: hours only ("+03"), with minutes only when there are any. */
function formatOffset(date: Date): string {
  // getTimezoneOffset is positive west of UTC, the opposite of the usual notation
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes < 0 ? '-' : '+';
  const absolute = Math.abs(offsetMinutes);
  const hours = padTwoDigits(Math.floor(absolute / MINUTES_PER_HOUR));
  const minutes = absolute % MINUTES_PER_HOUR;
  return minutes === 0 ? `${sign}${hours}` : `${sign}${hours}:${padTwoDigits(minutes)}`;
}

/** Formats like the ECR console: "August 08, 2026, 16:53:24 (UTC+03)". */
export function formatEcrDateTime(isoDate: string | null | undefined): string {
  if (!isoDate) return EMPTY_VALUE;
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return EMPTY_VALUE;
  return `${dateFormatter.format(date)}, ${timeFormatter.format(date)} (UTC${formatOffset(date)})`;
}

/** "Image size (MB)": the console divides by 1,048,576 and keeps two decimals. */
export function formatImageSize(sizeInBytes: number | null): string {
  return sizeInBytes === null
    ? EMPTY_VALUE
    : (sizeInBytes / BYTES_PER_MEGABYTE).toFixed(SIZE_DECIMALS);
}

export function formatTagMutability(
  repository: Pick<RepositorySummary, 'tagMutability' | 'tagMutabilityExclusions'>,
): string {
  const base = repository.tagMutability === 'IMMUTABLE' ? 'Immutable' : 'Mutable';
  return repository.tagMutabilityExclusions.length > 0 ? `${base} + Exclusions` : base;
}

export function formatEncryptionType(encryptionType: string): string {
  if (encryptionType === 'AES256') return 'AES-256';
  if (encryptionType === 'KMS') return 'AWS KMS';
  if (encryptionType === 'KMS_DSSE') return 'AWS KMS (dual-layer)';
  return encryptionType;
}

export function formatImageTags(tags: readonly string[]): string {
  return tags.length > 0 ? tags.join(', ') : EMPTY_VALUE;
}

/** What "Copy URI" copies: the first tag, or the digest of an untagged image. */
export function imageUri(
  repositoryUri: string,
  image: Pick<ImageSummary, 'tags' | 'digest'>,
): string {
  const [tag] = image.tags;
  return tag ? `${repositoryUri}:${tag}` : `${repositoryUri}@${image.digest}`;
}

/** "sha256:4f3c2b1a0d9e", for titles of untagged images. */
export function shortDigest(digest: string): string {
  return digest.startsWith(DIGEST_PREFIX)
    ? digest.slice(0, DIGEST_PREFIX.length + SHORT_DIGEST_LENGTH)
    : digest;
}

/** A JSON document indented for reading, such as a policy the emulator stores in its own layout. */
export function indentJson(policy: string): string {
  try {
    return JSON.stringify(JSON.parse(policy), null, 2);
  } catch {
    return policy;
  }
}

/** Statements in a policy document; one when Statement is a single object. */
export function countPolicyStatements(policy: string | null | undefined): number {
  if (!policy) return 0;
  try {
    const document = JSON.parse(policy) as { Statement?: unknown };
    if (Array.isArray(document.Statement)) return document.Statement.length;
    return document.Statement ? 1 : 0;
  } catch {
    return 0;
  }
}

export function formatStatementCount(count: number): string {
  if (count === 0) return 'No statements';
  return count === 1 ? '1 statement' : `${count} statements`;
}

export function formatRepositoryTagCount(count: number): string {
  if (count === 0) return 'No repository tags';
  return count === 1 ? '1 repository tag' : `${count} repository tags`;
}
