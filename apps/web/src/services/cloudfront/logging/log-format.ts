import type { LogDelivery, LogOutputFormat } from '../cloudfront-types';

export const LEGACY_TYPE = 'Amazon S3 (Legacy)';

const TYPE_LABELS: Readonly<Record<string, string>> = {
  S3: 'Amazon S3',
  CWL: 'CloudWatch Logs',
  FH: 'Data Firehose',
};

export const FORMAT_LABELS: Readonly<Record<LogOutputFormat, string>> = {
  json: 'JSON',
  plain: 'Plain',
  w3c: 'W3C',
  raw: 'Raw',
  parquet: 'Parquet',
};

const DELIMITER_LABELS: Readonly<Record<string, string>> = {
  '\t': 'Tab',
  ' ': 'Space',
  ',': 'Comma',
};
export const DELIMITERS: readonly string[] = Object.keys(DELIMITER_LABELS);

/** The fields of a new destination: all but "timestamp", as CloudWatch Logs suggests. */
export const DEFAULT_LOG_FIELDS: readonly string[] = [
  'date',
  'time',
  'x-edge-location',
  'sc-bytes',
  'c-ip',
  'cs-method',
  'cs-protocol',
  'cs-host',
  'cs-uri-stem',
  'sc-status',
  'cs-referer',
  'cs-user-agent',
  'cs-uri-query',
  'cs-cookie',
  'x-edge-result-type',
  'x-edge-request-id',
  'x-host-header',
  'cs-bytes',
  'time-taken',
  'x-forwarded-for',
  'ssl-protocol',
  'ssl-cipher',
  'x-edge-response-result-type',
  'cs-protocol-version',
  'fle-status',
  'fle-encrypted-fields',
  'c-port',
  'time-to-first-byte',
  'x-edge-detailed-result-type',
  'sc-content-type',
  'sc-content-len',
  'sc-range-start',
  'sc-range-end',
  'origin-fbl',
  'origin-lbl',
  'asn',
];
export const LOG_FIELDS: readonly string[] = [...DEFAULT_LOG_FIELDS, 'timestamp'];

const BUCKET_ARN_PREFIX = 'arn:aws:s3:::';
const BUCKET_DOMAIN_SUFFIX = /\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/;

export function typeLabelOf(kind: string): string {
  return TYPE_LABELS[kind] ?? kind;
}

export function formatLabelOf(format: string): string {
  return FORMAT_LABELS[format as LogOutputFormat] ?? format;
}

/** A stored delimiter can be missing: the fields then follow each other without a gap. */
export function delimiterLabelOf(delimiter: string): string {
  return DELIMITER_LABELS[delimiter] ?? (delimiter || 'None');
}

/** The bucket and the prefix of a destination in S3. */
export function bucketOf({ destinationArn }: LogDelivery): { bucketName: string; prefix: string } {
  const [bucketName = '', ...folders] = destinationArn.replace(BUCKET_ARN_PREFIX, '').split('/');
  return { bucketName, prefix: folders.join('/') };
}

/** The legacy logging stores the domain name of its bucket. */
export function toBucketDomain(bucketName: string): string {
  return `${bucketName}.s3.amazonaws.com`;
}

export function bucketNameOfDomain(domainName: string): string {
  return domainName.replace(BUCKET_DOMAIN_SUFFIX, '');
}

export function withPrefix(bucketName: string, prefix: string): string {
  return prefix ? `${bucketName}/${prefix}` : bucketName;
}
