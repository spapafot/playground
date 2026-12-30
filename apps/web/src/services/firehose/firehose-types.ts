export type TagMap = Record<string, string>;

export type Compression = 'UNCOMPRESSED' | 'GZIP' | 'Snappy' | 'ZIP' | 'HADOOP_SNAPPY';
export type ContentEncoding = 'NONE' | 'GZIP';

/** The settings that a delivery and a backup to Amazon S3 have in common. */
export interface S3Delivery {
  bucket: string;
  prefix: string;
  errorPrefix: string;
  bufferSizeMb: number;
  bufferIntervalSeconds: number;
  compression: Compression;
  /** Null for the encryption setting of the bucket. */
  kmsKeyArn: string | null;
}

export type Deaggregation = { type: 'JSON' } | { type: 'DELIMITED'; delimiter: string };

export interface S3Destination extends S3Delivery {
  type: 'S3';
  fileExtension: string;
  timeZone: string;
  newLineDelimiter: boolean;
  /** Fixed when a stream is created. */
  isPartitioned: boolean;
  /** Only with dynamic partitioning. */
  partitioningRetrySeconds: number | null;
  deaggregation: Deaggregation | null;
  /** The jq expression that makes the partition keys, for example "{team:.team}". */
  partitionQuery: string | null;
}

export interface HttpAttribute {
  name: string;
  value: string;
}

/** Firehose never tells the access key again, or whether there is one. */
export interface HttpDestination {
  type: 'HttpEndpoint';
  url: string;
  endpointName: string;
  contentEncoding: ContentEncoding;
  attributes: HttpAttribute[];
  retrySeconds: number;
  bufferSizeMb: number;
  bufferIntervalSeconds: number;
  /** The secret that holds the access key. Only for an endpoint that another tool set up so. */
  secretArn?: string;
}

/** A stream that another tool made with a destination that Playground has no settings for. */
export interface OtherDestination {
  type: 'Other';
  label: string;
}

export type Destination = S3Destination | HttpDestination | OtherDestination;
export type HttpDestinationInput = HttpDestination & { accessKey?: string };
export type DestinationInput = S3Destination | HttpDestinationInput;

export interface Transformation {
  lambda: {
    functionArn: string;
    /** Null when the stream leaves it to Firehose. */
    bufferSizeMb: number | null;
    bufferIntervalSeconds: number | null;
  } | null;
  decompressesLogs: boolean;
  extractsMessages: boolean;
}

/** "Disabled" and "Enabled" for a delivery to S3, the other two for an HTTP endpoint. */
export type BackupMode = 'Disabled' | 'Enabled' | 'FailedDataOnly' | 'AllData';

export interface Backup {
  mode: BackupMode;
  settings: S3Delivery | null;
}

export interface FirehoseStream {
  name: string;
  arn: string;
  /** "CREATING", "ACTIVE", "DELETING", "CREATING_FAILED" or "DELETING_FAILED". */
  status: string;
  failure: string | null;
  createdAt: string | null;
  /** Null for Direct PUT. */
  kinesisSource: { streamArn: string; roleArn: string } | null;
  encryption: {
    /** "ENABLED", "ENABLING", "ENABLING_FAILED", "DISABLED", "DISABLING" or "DISABLING_FAILED". */
    status: string;
    /** Null for the key that Firehose owns. */
    keyArn: string | null;
    failure: string | null;
  };
  destination: Destination;
  transformation: Transformation;
  /** Null for a destination that Playground has no settings for, like the next two. */
  backup: Backup | null;
  errorLogging: { isEnabled: boolean; logGroupName: string; logStreamName: string } | null;
  roleArn: string | null;
  /** The console uses one role for everything, but other tools can give these a role of their own. */
  backupRoleArn: string | null;
  functionRoleArn: string | null;
}

export interface FirehoseStreamDetails extends FirehoseStream {
  tags: TagMap;
}

export interface EncryptionInput {
  isEnabled: boolean;
  keyArn: string | null;
}

export interface CreateFirehoseStreamInput {
  name: string;
  roleArn: string;
  sourceStreamArn: string | null;
  destination: DestinationInput;
  transformation: Transformation;
  backup: Backup;
  hasErrorLogging: boolean;
  encryption?: EncryptionInput;
  tags: TagMap;
}

/** What the forms change, by the last part of the address in the API. */
export interface StreamSections {
  transformation: Transformation;
  destination: Destination | DestinationInput;
  backup: Backup;
  encryption: EncryptionInput;
  'error-logging': boolean;
  'service-role': string;
}
export type StreamSectionName = keyof StreamSections;

/** A section with the one that its form was opened with. */
export interface SectionChange<Name extends StreamSectionName> {
  value: StreamSections[Name];
  loaded: StreamSections[Name] | undefined;
}

export interface PutRecordsResult {
  failedCount: number;
  /** Why the first of them failed. */
  failure: string | null;
}
