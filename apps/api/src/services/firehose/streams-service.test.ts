import {
  CreateDeliveryStreamCommand,
  DescribeDeliveryStreamCommand,
  FirehoseClient,
  ListDeliveryStreamsCommand,
  ListTagsForDeliveryStreamCommand,
  PutRecordBatchCommand,
} from '@aws-sdk/client-firehose';
import {
  CreateRoleCommand,
  DeleteRolePolicyCommand,
  GetRoleCommand,
  GetRolePolicyCommand,
  IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { GetBucketEncryptionCommand, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CreateFirehoseStreamInput } from './create-stream-service.js';
import {
  createTestRoutes,
  describedStream,
  firehoseError,
  FUNCTION_ARN,
  PLAYGROUND_ROLE,
  POLICY_NAME,
  ROLE_ARN,
  STREAM_NAME,
} from './test-routes.js';

const firehoseMock = mockClient(FirehoseClient);
const iamMock = mockClient(IAMClient);
const s3Mock = mockClient(S3Client);
const send = createTestRoutes();

const DELIVERY = {
  bucket: 'lake',
  prefix: 'orders/',
  errorPrefix: '',
  bufferSizeMb: 5,
  bufferIntervalSeconds: 300,
  compression: 'UNCOMPRESSED',
  kmsKeyArn: null,
} as const;

const NEW_STREAM: CreateFirehoseStreamInput = {
  name: STREAM_NAME,
  roleArn: ROLE_ARN,
  sourceStreamArn: null,
  destination: {
    type: 'S3',
    ...DELIVERY,
    fileExtension: '',
    timeZone: 'UTC',
    newLineDelimiter: false,
    isPartitioned: false,
    partitioningRetrySeconds: null,
    deaggregation: null,
    partitionQuery: null,
  },
  transformation: { lambda: null, decompressesLogs: false, extractsMessages: false },
  backup: { mode: 'Disabled', settings: null },
  hasErrorLogging: false,
};

const createdInput = () => firehoseMock.commandCalls(CreateDeliveryStreamCommand)[0]?.args[0].input;

beforeEach(() => {
  firehoseMock.reset();
  iamMock.reset();
  s3Mock.reset();
  s3Mock.on(GetBucketEncryptionCommand).resolves({});
  iamMock.on(GetRoleCommand).resolves({ Role: { ...PLAYGROUND_ROLE, Description: 'Own' } });
});

describe('the list of Firehose streams', () => {
  it('should read every page and leave out a stream that was deleted meanwhile', async () => {
    firehoseMock
      .on(ListDeliveryStreamsCommand, { ExclusiveStartDeliveryStreamName: undefined })
      .resolves({ DeliveryStreamNames: ['clicks', 'gone'], HasMoreDeliveryStreams: true })
      .on(ListDeliveryStreamsCommand, { ExclusiveStartDeliveryStreamName: 'gone' })
      .resolves({ DeliveryStreamNames: [STREAM_NAME], HasMoreDeliveryStreams: false })
      .on(DescribeDeliveryStreamCommand)
      .callsFake(({ DeliveryStreamName: name }) => {
        if (name === 'gone') throw firehoseError('ResourceNotFoundException');
        return { DeliveryStreamDescription: describedStream({}, { DeliveryStreamName: name }) };
      });

    const { body } = await send('GET', '/streams');

    expect(body.streams.map((stream: { name: string }) => stream.name)).toEqual([
      'clicks',
      STREAM_NAME,
    ]);
  });
});

describe('the settings of a stream', () => {
  async function readStream(description = describedStream()) {
    firehoseMock
      .on(DescribeDeliveryStreamCommand)
      .resolves({ DeliveryStreamDescription: description })
      .on(ListTagsForDeliveryStreamCommand)
      .resolves({ Tags: [{ Key: 'team', Value: 'web' }], HasMoreTags: false });
    return (await send('GET', `/streams/${STREAM_NAME}`)).body.stream;
  }

  it('should read the processors as settings', async () => {
    const stream = await readStream(
      describedStream({
        s3: {
          ProcessingConfiguration: {
            Enabled: true,
            Processors: [
              {
                Type: 'RecordDeAggregation',
                Parameters: [
                  { ParameterName: 'SubRecordType', ParameterValue: 'DELIMITED' },
                  { ParameterName: 'Delimiter', ParameterValue: 'fA==' },
                ],
              },
              {
                Type: 'Lambda',
                Parameters: [
                  { ParameterName: 'LambdaArn', ParameterValue: FUNCTION_ARN },
                  { ParameterName: 'BufferSizeInMBs', ParameterValue: '0.5' },
                ],
              },
              {
                Type: 'MetadataExtraction',
                Parameters: [
                  { ParameterName: 'MetadataExtractionQuery', ParameterValue: '{a:.a}' },
                ],
              },
              { Type: 'AppendDelimiterToRecord' },
            ],
          },
        },
      }),
    );

    expect(stream).toMatchObject({
      transformation: {
        lambda: { functionArn: FUNCTION_ARN, bufferSizeMb: 0.5, bufferIntervalSeconds: null },
        decompressesLogs: false,
      },
      destination: {
        newLineDelimiter: true,
        deaggregation: { type: 'DELIMITED', delimiter: '|' },
        partitionQuery: '{a:.a}',
      },
      tags: { team: 'web' },
    });
  });

  it('should leave out processors that are turned off', async () => {
    const stream = await readStream(
      describedStream({
        s3: {
          ProcessingConfiguration: {
            Enabled: false,
            Processors: [{ Type: 'AppendDelimiterToRecord' }],
          },
        },
      }),
    );

    expect(stream.destination.newLineDelimiter).toBe(false);
  });

  it('should name a destination that Playground has no settings for', async () => {
    const stream = await readStream(
      describedStream(
        {},
        { Destinations: [{ DestinationId: 'd', SplunkDestinationDescription: {} }] },
      ),
    );

    expect(stream).toMatchObject({ destination: { type: 'Other', label: 'Splunk' }, backup: null });
  });
});

describe('the creation of a stream', () => {
  it('should send only the parts that are in use', async () => {
    firehoseMock.on(CreateDeliveryStreamCommand).resolves({});

    const { status, body } = await send('POST', '/streams', NEW_STREAM);

    expect({ status, body }).toEqual({ status: 201, body: { stream: { name: STREAM_NAME } } });
    expect(createdInput()).toEqual({
      DeliveryStreamName: STREAM_NAME,
      DeliveryStreamType: 'DirectPut',
      ExtendedS3DestinationConfiguration: {
        RoleARN: ROLE_ARN,
        BucketARN: 'arn:aws:s3:::lake',
        Prefix: 'orders/',
        ErrorOutputPrefix: '',
        FileExtension: '',
        CustomTimeZone: 'UTC',
        BufferingHints: { SizeInMBs: 5, IntervalInSeconds: 300 },
        CompressionFormat: 'UNCOMPRESSED',
        EncryptionConfiguration: { NoEncryptionConfig: 'NoEncryption' },
        CloudWatchLoggingOptions: { Enabled: false },
        ProcessingConfiguration: { Enabled: false, Processors: [] },
      },
    });
  });

  it('should give the source, the endpoint, the backup and the key of an HTTP stream', async () => {
    firehoseMock.on(CreateDeliveryStreamCommand).resolves({});
    const sourceStreamArn = 'arn:aws:kinesis:us-east-1:000000000000:stream/clicks';

    await send('POST', '/streams', {
      ...NEW_STREAM,
      sourceStreamArn,
      destination: {
        type: 'HttpEndpoint',
        url: 'https://collector.example.com/in',
        endpointName: '',
        accessKey: 'open-sesame',
        contentEncoding: 'GZIP',
        attributes: [],
        retrySeconds: 10,
        bufferSizeMb: 1,
        bufferIntervalSeconds: 0,
      },
      backup: { mode: 'AllData', settings: DELIVERY },
      hasErrorLogging: true,
    });

    expect(createdInput()).toMatchObject({
      DeliveryStreamType: 'KinesisStreamAsSource',
      KinesisStreamSourceConfiguration: { KinesisStreamARN: sourceStreamArn, RoleARN: ROLE_ARN },
      HttpEndpointDestinationConfiguration: {
        EndpointConfiguration: {
          Url: 'https://collector.example.com/in',
          AccessKey: 'open-sesame',
        },
        S3BackupMode: 'AllData',
        S3Configuration: { BucketARN: 'arn:aws:s3:::lake', RoleARN: ROLE_ARN },
        CloudWatchLoggingOptions: { Enabled: true, LogGroupName: '/aws/kinesisfirehose/orders' },
      },
    });
  });

  it('should give the role of Playground its permissions first, and take them back', async () => {
    iamMock
      .on(GetRoleCommand)
      .resolves({ Role: PLAYGROUND_ROLE })
      .on(GetRolePolicyCommand)
      .rejects(firehoseError('NoSuchEntityException'));
    firehoseMock
      .on(CreateDeliveryStreamCommand)
      .rejects(firehoseError('InvalidArgumentException', 'No such bucket'));

    const { status, body } = await send('POST', '/streams', {
      ...NEW_STREAM,
      transformation: {
        ...NEW_STREAM.transformation,
        lambda: { functionArn: FUNCTION_ARN, bufferSizeMb: 1, bufferIntervalSeconds: 60 },
      },
    });

    expect({ status, message: body.error.message }).toEqual({
      status: 400,
      message: 'No such bucket',
    });
    const [granted] = iamMock.commandCalls(PutRolePolicyCommand);
    const policy = JSON.parse(granted?.args[0].input.PolicyDocument ?? '');
    expect(policy.Statement).toEqual([
      expect.objectContaining({ Resource: ['arn:aws:s3:::lake', 'arn:aws:s3:::lake/*'] }),
      expect.objectContaining({ Resource: [FUNCTION_ARN] }),
    ]);
    expect(iamMock.commandCalls(DeleteRolePolicyCommand)[0]?.args[0].input).toEqual({
      RoleName: 'delivery',
      PolicyName: POLICY_NAME,
    });
  });

  it('should refuse a prefix with a key of a function when there is no function', async () => {
    const { status, body } = await send('POST', '/streams', {
      ...NEW_STREAM,
      destination: {
        ...NEW_STREAM.destination,
        prefix: '!{partitionKeyFromLambda:day}/',
        errorPrefix: 'failed/!{firehose:error-output-type}/',
        bufferSizeMb: 64,
        isPartitioned: true,
        partitioningRetrySeconds: 300,
      },
    });

    expect(status).toBe(400);
    expect(body.error.message).toContain('"day"');
    expect(createdInput()).toBeUndefined();
  });

  it('should refuse an HTTP address and a backup interval below a minute', async () => {
    const httpDestination = {
      ...NEW_STREAM.destination,
      type: 'HttpEndpoint',
      url: 'http://a.test',
    };
    const backup = { mode: 'Enabled', settings: { ...DELIVERY, bufferIntervalSeconds: 0 } };

    const withHttp = await send('POST', '/streams', {
      ...NEW_STREAM,
      destination: httpDestination,
    });
    const withShortBackup = await send('POST', '/streams', { ...NEW_STREAM, backup });

    expect([withHttp.status, withShortBackup.status]).toEqual([400, 400]);
    expect(createdInput()).toBeUndefined();
  });
});

describe('the lookups and records', () => {
  it('should make a role that Firehose can assume and that has no permissions yet', async () => {
    iamMock.on(CreateRoleCommand).resolves({ Role: PLAYGROUND_ROLE });

    const { status } = await send('POST', '/service-roles', { roleName: 'delivery' });

    expect(status).toBe(201);
    const input = iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input;
    expect(input?.AssumeRolePolicyDocument).toContain('firehose.amazonaws.com');
    expect(iamMock.commandCalls(PutRolePolicyCommand)).toHaveLength(0);
  });

  it('should count the records that Firehose refused and say why', async () => {
    firehoseMock.on(PutRecordBatchCommand).resolves({
      FailedPutCount: 1,
      RequestResponses: [
        { RecordId: 'r' },
        { ErrorCode: 'ServiceUnavailableException', ErrorMessage: 'Slow down' },
      ],
    });

    const { body } = await send('POST', `/streams/${STREAM_NAME}/records`, { records: ['a', 'b'] });

    expect(body).toEqual({ result: { failedCount: 1, failure: 'Slow down' } });
  });
});
