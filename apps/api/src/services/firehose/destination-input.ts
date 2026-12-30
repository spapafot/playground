import type {
  BufferingHints,
  CloudWatchLoggingOptions,
  EncryptionConfiguration,
  HttpEndpointConfiguration,
  HttpEndpointRequestConfiguration,
  S3DestinationUpdate,
} from '@aws-sdk/client-firehose';
import type { ErrorLoggingDto, HttpDestinationDto, S3DeliveryDto } from './destination.js';
import { bucketArn } from './firehose-common.js';

export function toBufferingHints(settings: {
  bufferSizeMb: number;
  bufferIntervalSeconds: number;
}): BufferingHints {
  return {
    SizeInMBs: settings.bufferSizeMb,
    IntervalInSeconds: settings.bufferIntervalSeconds,
  };
}

export function toEncryption(kmsKeyArn: string | null): EncryptionConfiguration {
  return kmsKeyArn === null
    ? { NoEncryptionConfig: 'NoEncryption' }
    : { KMSEncryptionConfig: { AWSKMSKeyARN: kmsKeyArn } };
}

/** The same members for a new stream and for an update, which replaces what is given. */
export function toS3Delivery(settings: S3DeliveryDto) {
  return {
    BucketARN: bucketArn(settings.bucket),
    Prefix: settings.prefix,
    ErrorOutputPrefix: settings.errorPrefix,
    BufferingHints: toBufferingHints(settings),
    CompressionFormat: settings.compression,
    EncryptionConfiguration: toEncryption(settings.kmsKeyArn),
  } satisfies S3DestinationUpdate;
}

export function toLoggingOptions(logging: ErrorLoggingDto): CloudWatchLoggingOptions {
  return logging.isEnabled
    ? {
        Enabled: true,
        LogGroupName: logging.logGroupName,
        LogStreamName: logging.logStreamName,
      }
    : { Enabled: false };
}

/** Firehose replaces the endpoint as a whole: without the key, it forgets the one that it has. */
export function toEndpoint(
  { url, endpointName }: Pick<HttpDestinationDto, 'url' | 'endpointName'>,
  accessKey: string | undefined,
): HttpEndpointConfiguration {
  return {
    Url: url,
    ...(endpointName && { Name: endpointName }),
    ...(accessKey && { AccessKey: accessKey }),
  };
}

export function toRequestConfiguration({
  contentEncoding,
  attributes,
}: Pick<HttpDestinationDto, 'contentEncoding' | 'attributes'>): HttpEndpointRequestConfiguration {
  return {
    ContentEncoding: contentEncoding,
    CommonAttributes: attributes.map(({ name, value }) => ({
      AttributeName: name,
      AttributeValue: value,
    })),
  };
}
