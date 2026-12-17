import type { AccessLogging } from '../s3-types';

const S3_DESTINATION_PATTERN = /^s3:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])\/?(.*)$/;

export interface LoggingDestination {
  targetBucket: string;
  targetPrefix: string;
}

/** Splits "s3://bucket/prefix", or returns null when the text is not such a URI. */
export function parseLoggingDestination(uri: string): LoggingDestination | null {
  const match = S3_DESTINATION_PATTERN.exec(uri.trim());
  return match ? { targetBucket: match[1] ?? '', targetPrefix: match[2] ?? '' } : null;
}

export function formatLoggingDestination(logging: LoggingDestination): string {
  return `s3://${logging.targetBucket}/${logging.targetPrefix}`;
}

const UNIQUE_NAME = '[YYYY]-[MM]-[DD]-[hh]-[mm]-[ss]-[UniqueString]';

export const SIMPLE_KEY_FORMAT = `[DestinationPrefix]${UNIQUE_NAME}`;
export const PARTITIONED_KEY_FORMAT =
  '[DestinationPrefix][SourceAccountId]/[SourceRegion]/[SourceBucket]/[YYYY]/[MM]/[DD]/' +
  UNIQUE_NAME;

export function formatLogKeyFormat(keyFormat: AccessLogging['keyFormat']): string {
  return keyFormat === 'simple' ? SIMPLE_KEY_FORMAT : PARTITIONED_KEY_FORMAT;
}

export const LOG_DATE_SOURCES = {
  'event-time': 'S3 event time',
  'delivery-time': 'Log file delivery time',
} as const;
