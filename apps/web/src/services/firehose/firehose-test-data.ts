import type {
  Backup,
  FirehoseStreamDetails,
  HttpDestination,
  S3Delivery,
  S3Destination,
} from './firehose-types';

export const ROLE_ARN = 'arn:aws:iam::000000000000:role/delivery';
export const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:clean';
export const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/1a2b3c';
export const DATA_STREAM_ARN = 'arn:aws:kinesis:us-east-1:000000000000:stream/clicks';

export const S3_DELIVERY: S3Delivery = {
  bucket: 'lake',
  prefix: 'orders/',
  errorPrefix: 'failed/',
  bufferSizeMb: 5,
  bufferIntervalSeconds: 300,
  compression: 'UNCOMPRESSED',
  kmsKeyArn: null,
};

export const S3_DESTINATION: S3Destination = {
  type: 'S3',
  ...S3_DELIVERY,
  fileExtension: '',
  timeZone: 'UTC',
  newLineDelimiter: false,
  isPartitioned: false,
  partitioningRetrySeconds: null,
  deaggregation: null,
  partitionQuery: null,
};

export const HTTP_DESTINATION: HttpDestination = {
  type: 'HttpEndpoint',
  url: 'https://collector.example.com/in',
  endpointName: 'Collector',
  contentEncoding: 'GZIP',
  attributes: [{ name: 'stage', value: 'test' }],
  retrySeconds: 30,
  bufferSizeMb: 4,
  bufferIntervalSeconds: 60,
};

export const HTTP_BACKUP: Backup = { mode: 'FailedDataOnly', settings: S3_DELIVERY };

export const STREAM: FirehoseStreamDetails = {
  name: 'orders',
  arn: 'arn:aws:firehose:us-east-1:000000000000:deliverystream/orders',
  status: 'ACTIVE',
  failure: null,
  createdAt: '2026-12-01T08:30:00.000Z',
  kinesisSource: null,
  encryption: { status: 'DISABLED', keyArn: null, failure: null },
  destination: S3_DESTINATION,
  transformation: { lambda: null, decompressesLogs: false, extractsMessages: false },
  backup: { mode: 'Disabled', settings: null },
  errorLogging: { isEnabled: false, logGroupName: '', logStreamName: '' },
  roleArn: ROLE_ARN,
  backupRoleArn: null,
  functionRoleArn: null,
  tags: {},
};

export const HTTP_STREAM: FirehoseStreamDetails = {
  ...STREAM,
  destination: HTTP_DESTINATION,
  backup: HTTP_BACKUP,
};

export const STREAMS_URL = '/api/firehose/streams';
export const STREAM_URL = `${STREAMS_URL}/orders`;
export const STREAM_PATH = '/firehose/streams/details/orders';
