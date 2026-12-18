import type { AccessLogging } from '../s3-types';
import { parseS3Uri } from '../s3-uri';

export interface LoggingDestination {
  targetBucket: string;
  targetPrefix: string;
}

export function parseLoggingDestination(uri: string): LoggingDestination | null {
  const location = parseS3Uri(uri);
  return location && { targetBucket: location.bucket, targetPrefix: location.prefix };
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
