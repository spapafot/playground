import type { BackupMode, Compression, FirehoseStream } from './firehose-types';

export const NOT_ENABLED = 'Not enabled';
export const ENABLED = 'Enabled';

export const COMPRESSION_LABELS: Readonly<Record<Compression, string>> = {
  UNCOMPRESSED: NOT_ENABLED,
  GZIP: 'GZIP',
  Snappy: 'Snappy',
  ZIP: 'Zip',
  HADOOP_SNAPPY: 'Hadoop-Compatible Snappy',
};

export const BACKUP_MODE_LABELS: Readonly<Record<BackupMode, string>> = {
  Disabled: NOT_ENABLED,
  Enabled: ENABLED,
  FailedDataOnly: 'Failed data only',
  AllData: 'All data',
};

export const DESTINATION_LABELS = { S3: 'Amazon S3', HttpEndpoint: 'HTTP Endpoint' } as const;

const ENCRYPTION_LABELS: Readonly<Record<string, string>> = {
  ENABLED,
  ENABLING: 'Turning on',
  ENABLING_FAILED: 'Failed to turn on',
  DISABLED: NOT_ENABLED,
  DISABLING: 'Turning off',
  DISABLING_FAILED: 'Failed to turn off',
};

export function enabledLabel(isEnabled: boolean): string {
  return isEnabled ? ENABLED : NOT_ENABLED;
}

export function sourceLabel({ kinesisSource }: Pick<FirehoseStream, 'kinesisSource'>): string {
  return kinesisSource ? 'Amazon Kinesis Data Streams' : 'Direct PUT';
}

export function destinationLabel({ destination }: Pick<FirehoseStream, 'destination'>): string {
  return destination.type === 'Other' ? destination.label : DESTINATION_LABELS[destination.type];
}

export function encryptionLabel(status: string): string {
  return ENCRYPTION_LABELS[status] ?? status;
}

/** For example "1 second". A field gives its text. */
export function formatSeconds(seconds: number | string): string {
  return `${seconds} ${Number(seconds) === 1 ? 'second' : 'seconds'}`;
}

/** "CREATING_FAILED" as "Creating failed". */
export function formatStatus(status: string): string {
  const text = status.toLowerCase().replaceAll('_', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
