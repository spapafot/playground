import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import {
  type DeliveryStreamDescription,
  type ExtendedS3DestinationDescription,
  FirehoseClient,
  type HttpEndpointDestinationDescription,
} from '@aws-sdk/client-firehose';
import { IAMClient } from '@aws-sdk/client-iam';
import { KinesisClient } from '@aws-sdk/client-kinesis';
import { KMSClient } from '@aws-sdk/client-kms';
import { S3Client } from '@aws-sdk/client-s3';
import { toApiError } from '../../emulator/errors.js';
import { createFirehoseRoutes } from './routes.js';

export const STREAM_NAME = 'orders';
/** With the first characters of the SHA-256 hash of the stream name. */
export const POLICY_NAME = 'PlaygroundFirehose-orders-1c168adb';
export const ROLE_ARN = 'arn:aws:iam::000000000000:role/delivery';
export const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:clean:$LATEST';
export const DESTINATION_ID = 'destinationId-000000000001';

export const S3_DESTINATION: ExtendedS3DestinationDescription = {
  RoleARN: ROLE_ARN,
  BucketARN: 'arn:aws:s3:::lake',
  Prefix: 'orders/',
  BufferingHints: { SizeInMBs: 5, IntervalInSeconds: 300 },
  CompressionFormat: 'UNCOMPRESSED',
  EncryptionConfiguration: { NoEncryptionConfig: 'NoEncryption' },
  S3BackupMode: 'Disabled',
};

export const HTTP_DESTINATION: HttpEndpointDestinationDescription = {
  RoleARN: ROLE_ARN,
  EndpointConfiguration: { Url: 'https://collector.example.com/in', Name: 'Collector' },
  RequestConfiguration: {
    ContentEncoding: 'GZIP',
    CommonAttributes: [{ AttributeName: 'stage', AttributeValue: 'test' }],
  },
  BufferingHints: { SizeInMBs: 4, IntervalInSeconds: 60 },
  RetryOptions: { DurationInSeconds: 30 },
  S3BackupMode: 'FailedDataOnly',
  S3DestinationDescription: {
    RoleARN: ROLE_ARN,
    BucketARN: 'arn:aws:s3:::lake',
    BufferingHints: { SizeInMBs: 5, IntervalInSeconds: 300 },
    CompressionFormat: 'UNCOMPRESSED',
    EncryptionConfiguration: { NoEncryptionConfig: 'NoEncryption' },
  },
};

/** Its description tells that Playground may change its permissions. */
export const PLAYGROUND_ROLE = {
  Path: '/',
  RoleId: 'role-1',
  CreateDate: new Date(0),
  RoleName: 'delivery',
  Arn: ROLE_ARN,
  Description: 'Created by Playground as the service role of a Firehose stream',
};

interface Destinations {
  s3?: Partial<ExtendedS3DestinationDescription>;
  http?: Partial<HttpEndpointDestinationDescription>;
}

/** A stream as Firehose describes it: with S3 as the destination, or with an HTTP endpoint. */
export function describedStream(
  { s3, http }: Destinations = {},
  changes: Partial<DeliveryStreamDescription> = {},
): DeliveryStreamDescription {
  return {
    DeliveryStreamName: STREAM_NAME,
    DeliveryStreamARN: `arn:aws:firehose:us-east-1:000000000000:deliverystream/${STREAM_NAME}`,
    DeliveryStreamStatus: 'ACTIVE',
    DeliveryStreamType: 'DirectPut',
    VersionId: '3',
    Destinations: [
      {
        DestinationId: DESTINATION_ID,
        ...(http
          ? { HttpEndpointDestinationDescription: { ...HTTP_DESTINATION, ...http } }
          : { ExtendedS3DestinationDescription: { ...S3_DESTINATION, ...s3 } }),
      },
    ],
    HasMoreDestinations: false,
    ...changes,
  };
}

/** An error as the SDK throws it. The emulator answers 400 for all of them. */
export function firehoseError(name: string, message = name): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 400 } });
}

/** The Firehose routes on SDK clients that the tests mock, with the error answers of the app. */
export function createTestRoutes() {
  const routes = createFirehoseRoutes({
    firehose: () => new FirehoseClient({}),
    cloudwatch: () => new CloudWatchClient({}),
    iam: () => new IAMClient({}),
    s3: () => new S3Client({}),
    kinesis: () => new KinesisClient({}),
    kms: () => new KMSClient({}),
  });
  routes.onError((error, context) => {
    const { status, code, message } = toApiError(error);
    return context.json({ error: { code, message } }, status);
  });

  return async function send(method: string, path: string, body?: unknown) {
    const response = await routes.request(path, {
      method,
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : undefined };
  };
}
