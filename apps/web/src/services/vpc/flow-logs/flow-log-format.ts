import { formatValue, MISSING_VALUE } from '../../ec2/ec2-format';

const SECONDS_PER_MINUTE = 60;

const TRAFFIC_TYPE_LABELS: Readonly<Record<string, string>> = {
  ACCEPT: 'Accept',
  REJECT: 'Reject',
  ALL: 'All',
};
const DESTINATION_TYPE_LABELS: Readonly<Record<string, string>> = {
  'cloud-watch-logs': 'CloudWatch Logs',
  s3: 'S3',
  'kinesis-data-firehose': 'Amazon Data Firehose',
};

const FILE_FORMAT_LABELS: Readonly<Record<string, string>> = {
  'plain-text': 'Text',
  parquet: 'Parquet',
};

export function formatTrafficType(type: string | null): string {
  return formatValue(TRAFFIC_TYPE_LABELS[type ?? ''] ?? type);
}

export function formatDestinationType(type: string | null): string {
  return formatValue(DESTINATION_TYPE_LABELS[type ?? ''] ?? type);
}

export function formatFileFormat(format: string | null): string {
  return formatValue(FILE_FORMAT_LABELS[format ?? ''] ?? format);
}

/** "1 minute" or "10 minutes". */
export function formatInterval(seconds: number | null): string {
  if (seconds === null) return MISSING_VALUE;
  const minutes = seconds / SECONDS_PER_MINUTE;
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

/** The bucket of "arn:aws:s3:::my-bucket/folder/". */
export function bucketNameOf(bucketArn: string): string {
  return bucketArn.replace(/^arn:aws:s3:::/, '').split('/')[0] ?? '';
}

/** The role's name without its path. */
export function roleNameOf(roleArn: string): string {
  return roleArn.split('/').at(-1) ?? roleArn;
}
