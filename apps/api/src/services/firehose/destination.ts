import type {
  CloudWatchLoggingOptions,
  CompressionFormat,
  ContentEncoding,
  DeliveryStreamDescription,
  DestinationDescription,
  EncryptionConfiguration,
  ExtendedS3DestinationDescription,
  HttpEndpointDestinationDescription,
  ProcessingConfiguration,
  S3DestinationDescription,
} from '@aws-sdk/client-firehose';
import { bucketFromArn } from './firehose-common.js';
import {
  activeProcessors,
  readFunctionRole,
  readRecordFormat,
  readTransformation,
  type RecordFormatDto,
  type TransformationDto,
} from './processors.js';

/** The settings that a delivery and a backup to Amazon S3 have in common. */
export interface S3DeliveryDto {
  bucket: string;
  prefix: string;
  errorPrefix: string;
  bufferSizeMb: number;
  bufferIntervalSeconds: number;
  compression: CompressionFormat;
  /** Null for the encryption setting of the bucket. */
  kmsKeyArn: string | null;
}

export interface S3DestinationDto extends S3DeliveryDto, RecordFormatDto {
  type: 'S3';
  fileExtension: string;
  timeZone: string;
  /** Fixed when a stream is created. */
  isPartitioned: boolean;
  /** Only with dynamic partitioning. */
  partitioningRetrySeconds: number | null;
}

export interface HttpAttributeDto {
  name: string;
  value: string;
}

/** Firehose never tells the access key again, or whether there is one. */
export interface HttpDestinationDto {
  type: 'HttpEndpoint';
  url: string;
  endpointName: string;
  contentEncoding: ContentEncoding;
  attributes: HttpAttributeDto[];
  retrySeconds: number;
  bufferSizeMb: number;
  bufferIntervalSeconds: number;
  /** The secret that holds the access key. Only for an endpoint that another tool set up so. */
  secretArn?: string;
}

/** A stream that another tool made with a destination that Playground has no settings for. */
export interface OtherDestinationDto {
  type: 'Other';
  label: string;
}

export type DestinationDto = S3DestinationDto | HttpDestinationDto | OtherDestinationDto;

/** "Disabled" and "Enabled" for a delivery to S3, the other two for an HTTP endpoint. */
export type BackupMode = 'Disabled' | 'Enabled' | 'FailedDataOnly' | 'AllData';

export interface BackupDto {
  mode: BackupMode;
  /** Null while there is no backup. */
  settings: S3DeliveryDto | null;
}

export interface ErrorLoggingDto {
  isEnabled: boolean;
  logGroupName: string;
  logStreamName: string;
}

export interface DestinationSettings {
  destination: DestinationDto;
  transformation: TransformationDto;
  backup: BackupDto | null;
  errorLogging: ErrorLoggingDto | null;
  roleArn: string | null;
  /** The console uses one role for everything, but other tools can give these a role of their own. */
  backupRoleArn: string | null;
  functionRoleArn: string | null;
}

const DEFAULT_TIME_ZONE = 'UTC';

const OTHER_DESTINATIONS = {
  RedshiftDestinationDescription: 'Amazon Redshift',
  ElasticsearchDestinationDescription: 'Amazon OpenSearch Service',
  AmazonopensearchserviceDestinationDescription: 'Amazon OpenSearch Service',
  AmazonOpenSearchServerlessDestinationDescription: 'Amazon OpenSearch Serverless',
  SplunkDestinationDescription: 'Splunk',
  SnowflakeDestinationDescription: 'Snowflake',
  IcebergDestinationDescription: 'Apache Iceberg Tables',
} as const satisfies Partial<Record<keyof DestinationDescription, string>>;

function readKmsKey(encryption: EncryptionConfiguration | undefined): string | null {
  return encryption?.KMSEncryptionConfig?.AWSKMSKeyARN ?? null;
}

function readS3Delivery(
  s3: S3DestinationDescription | ExtendedS3DestinationDescription,
): S3DeliveryDto {
  return {
    bucket: bucketFromArn(s3.BucketARN),
    prefix: s3.Prefix ?? '',
    errorPrefix: s3.ErrorOutputPrefix ?? '',
    bufferSizeMb: s3.BufferingHints?.SizeInMBs ?? 0,
    bufferIntervalSeconds: s3.BufferingHints?.IntervalInSeconds ?? 0,
    compression: s3.CompressionFormat ?? 'UNCOMPRESSED',
    kmsKeyArn: readKmsKey(s3.EncryptionConfiguration),
  };
}

function readErrorLogging(options: CloudWatchLoggingOptions | undefined): ErrorLoggingDto {
  return {
    isEnabled: options?.Enabled ?? false,
    logGroupName: options?.LogGroupName ?? '',
    logStreamName: options?.LogStreamName ?? '',
  };
}

function readProcessing(processing: ProcessingConfiguration | undefined) {
  const processors = activeProcessors(processing);
  return {
    transformation: readTransformation(processors),
    functionRoleArn: readFunctionRole(processors),
  };
}

function readS3Destination(s3: ExtendedS3DestinationDescription): DestinationSettings {
  const partitioning = s3.DynamicPartitioningConfiguration;
  const isPartitioned = partitioning?.Enabled ?? false;
  return {
    destination: {
      type: 'S3',
      ...readS3Delivery(s3),
      ...readRecordFormat(activeProcessors(s3.ProcessingConfiguration)),
      fileExtension: s3.FileExtension ?? '',
      timeZone: s3.CustomTimeZone ?? DEFAULT_TIME_ZONE,
      isPartitioned,
      partitioningRetrySeconds: isPartitioned
        ? (partitioning?.RetryOptions?.DurationInSeconds ?? null)
        : null,
    },
    ...readProcessing(s3.ProcessingConfiguration),
    backup: {
      mode: s3.S3BackupMode ?? 'Disabled',
      settings: s3.S3BackupDescription ? readS3Delivery(s3.S3BackupDescription) : null,
    },
    errorLogging: readErrorLogging(s3.CloudWatchLoggingOptions),
    roleArn: s3.RoleARN ?? null,
    backupRoleArn: s3.S3BackupDescription?.RoleARN ?? null,
  };
}

function readHttpDestination(http: HttpEndpointDestinationDescription): DestinationSettings {
  const attributes = http.RequestConfiguration?.CommonAttributes ?? [];
  const secret = http.SecretsManagerConfiguration;
  return {
    destination: {
      type: 'HttpEndpoint',
      url: http.EndpointConfiguration?.Url ?? '',
      endpointName: http.EndpointConfiguration?.Name ?? '',
      contentEncoding: http.RequestConfiguration?.ContentEncoding ?? 'NONE',
      attributes: attributes.map(({ AttributeName: name = '', AttributeValue: value = '' }) => ({
        name,
        value,
      })),
      retrySeconds: http.RetryOptions?.DurationInSeconds ?? 0,
      bufferSizeMb: http.BufferingHints?.SizeInMBs ?? 0,
      bufferIntervalSeconds: http.BufferingHints?.IntervalInSeconds ?? 0,
      ...(secret?.Enabled && secret.SecretARN && { secretArn: secret.SecretARN }),
    },
    ...readProcessing(http.ProcessingConfiguration),
    backup: {
      mode: http.S3BackupMode ?? 'FailedDataOnly',
      settings: http.S3DestinationDescription
        ? readS3Delivery(http.S3DestinationDescription)
        : null,
    },
    errorLogging: readErrorLogging(http.CloudWatchLoggingOptions),
    roleArn: http.RoleARN ?? null,
    backupRoleArn: http.S3DestinationDescription?.RoleARN ?? null,
  };
}

function readOtherDestination(description: DestinationDescription): DestinationSettings {
  const known = Object.entries(OTHER_DESTINATIONS).find(
    ([member]) => description[member as keyof DestinationDescription] !== undefined,
  );
  return {
    destination: { type: 'Other', label: known?.[1] ?? 'Unknown' },
    transformation: readTransformation([]),
    backup: null,
    errorLogging: null,
    roleArn: null,
    backupRoleArn: null,
    functionRoleArn: null,
  };
}

/** A stream has exactly one destination. */
export function readDestination(stream: DeliveryStreamDescription): DestinationSettings {
  const description = stream.Destinations?.[0];
  if (description?.HttpEndpointDestinationDescription) {
    return readHttpDestination(description.HttpEndpointDestinationDescription);
  }
  if (description?.ExtendedS3DestinationDescription) {
    return readS3Destination(description.ExtendedS3DestinationDescription);
  }
  return readOtherDestination(description ?? { DestinationId: undefined });
}
