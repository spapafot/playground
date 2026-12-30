import {
  DescribeDeliveryStreamCommand,
  type DeliveryStreamDescription,
  FirehoseClient,
  ListTagsForDeliveryStreamCommand,
  type Processor,
  UpdateDestinationCommand,
} from '@aws-sdk/client-firehose';
import { GetRoleCommand, IAMClient } from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createTestRoutes,
  describedStream,
  firehoseError,
  FUNCTION_ARN,
  ROLE_ARN,
  STREAM_NAME,
} from './test-routes.js';

/** Streams that another tool made in a way that Playground itself wouldn't. */
const firehoseMock = mockClient(FirehoseClient);
const iamMock = mockClient(IAMClient);
const send = createTestRoutes();

function processor(type: Processor['Type'], parameters: Record<string, string>): Processor {
  return {
    Type: type,
    Parameters: Object.entries(parameters).map(([name, value]) => ({
      ParameterName: name as NonNullable<Processor['Parameters']>[number]['ParameterName'],
      ParameterValue: value,
    })),
  };
}

const LAMBDA = processor('Lambda', { LambdaArn: FUNCTION_ARN, RoleArn: ROLE_ARN });
const OWN_DELIMITER = processor('AppendDelimiterToRecord', { Delimiter: '|END|' });
const partitionQuery = (query: string) =>
  processor('MetadataExtraction', {
    MetadataExtractionQuery: query,
    JsonParsingEngine: 'JQ-1.6',
  });

const processedStream = (...processors: Processor[]) =>
  describedStream({ s3: { ProcessingConfiguration: { Enabled: true, Processors: processors } } });

const partitionedStream = (...processors: Processor[]) =>
  describedStream({
    s3: {
      DynamicPartitioningConfiguration: { Enabled: true },
      ProcessingConfiguration: { Enabled: true, Processors: processors },
    },
  });

function mockStream(description: DeliveryStreamDescription): void {
  firehoseMock
    .on(DescribeDeliveryStreamCommand)
    .resolves({ DeliveryStreamDescription: description })
    .on(ListTagsForDeliveryStreamCommand)
    .resolves({ Tags: [], HasMoreTags: false })
    .on(UpdateDestinationCommand)
    .resolves({});
}

type Section = Record<string, unknown>;

/** Opens the stream, changes one section as its edit page does, and returns what Firehose gets. */
async function saveChange(
  section: 'destination' | 'transformation' | 'backup',
  change: (loaded: Section) => Section,
) {
  const { body } = await send('GET', `/streams/${STREAM_NAME}`);
  const loaded = body.stream[section] as Section;
  const answer = await send('PUT', `/streams/${STREAM_NAME}/${section}`, {
    value: change(loaded),
    loaded,
  });
  const update = firehoseMock.commandCalls(UpdateDestinationCommand)[0]?.args[0].input;
  return { ...answer, update: update?.ExtendedS3DestinationUpdate };
}

beforeEach(() => {
  firehoseMock.reset();
  iamMock.reset();
  iamMock.on(GetRoleCommand).rejects(firehoseError('NoSuchEntityException'));
});

describe('the processors of a stream', () => {
  it('should keep the own delimiter of the records when a partition key changes', async () => {
    mockStream(partitionedStream(partitionQuery('{team:.team}'), OWN_DELIMITER));

    const { update } = await saveChange('destination', (loaded) => ({
      ...loaded,
      partitionQuery: '{team:.group}',
    }));

    expect(update).toEqual({
      ProcessingConfiguration: {
        Enabled: true,
        Processors: [partitionQuery('{team:.group}'), OWN_DELIMITER],
      },
    });
  });

  it('should keep the own delimiter when the transformation changes', async () => {
    mockStream(processedStream(OWN_DELIMITER));

    const { update } = await saveChange('transformation', (loaded) => ({
      ...loaded,
      decompressesLogs: true,
      extractsMessages: true,
    }));

    expect(update?.ProcessingConfiguration?.Processors).toEqual([
      processor('Decompression', { CompressionFormat: 'GZIP' }),
      processor('CloudWatchLogProcessing', { DataMessageExtraction: 'true' }),
      OWN_DELIMITER,
    ]);
  });

  it('should send every other processor as it is stored, also in its place', async () => {
    const binaryDelimiter = processor('RecordDeAggregation', {
      SubRecordType: 'DELIMITED',
      Delimiter: '//4=',
    });
    const secondDelimiter = processor('AppendDelimiterToRecord', { Delimiter: '\\n' });
    const stored = [OWN_DELIMITER, secondDelimiter, LAMBDA, binaryDelimiter];
    mockStream(partitionedStream(...stored));

    const { update } = await saveChange('destination', (loaded) => ({
      ...loaded,
      partitionQuery: '{team:.team}',
    }));

    expect(update?.ProcessingConfiguration?.Processors).toEqual([
      partitionQuery('{team:.team}'),
      ...stored,
    ]);
  });

  it('should drop every delimiter of the records when the new line is turned off', async () => {
    mockStream(processedStream(LAMBDA, OWN_DELIMITER, OWN_DELIMITER));

    const { update } = await saveChange('destination', (loaded) => ({
      ...loaded,
      newLineDelimiter: false,
    }));

    expect(update?.ProcessingConfiguration?.Processors).toEqual([LAMBDA]);
  });

  it('should change only the edited parameters of the function', async () => {
    const transformer = processor('Lambda', {
      LambdaArn: FUNCTION_ARN,
      NumberOfRetries: '5',
      RoleArn: ROLE_ARN,
      BufferSizeInMBs: '1',
    });
    mockStream(processedStream(transformer));

    const { update } = await saveChange('transformation', (loaded) => ({
      ...loaded,
      lambda: { functionArn: FUNCTION_ARN, bufferSizeMb: 2, bufferIntervalSeconds: null },
    }));

    expect(update?.ProcessingConfiguration?.Processors).toEqual([
      processor('Lambda', {
        LambdaArn: FUNCTION_ARN,
        NumberOfRetries: '5',
        RoleArn: ROLE_ARN,
        BufferSizeInMBs: '2',
      }),
    ]);
  });

  it('should drop the log processing with the decompression, whatever it is set to', async () => {
    mockStream(
      processedStream(
        processor('Decompression', { CompressionFormat: 'GZIP' }),
        processor('CloudWatchLogProcessing', { DataMessageExtraction: 'false' }),
        LAMBDA,
      ),
    );

    const { update } = await saveChange('transformation', (loaded) => ({
      ...loaded,
      decompressesLogs: false,
    }));

    // Alone it refuses every record that does not come from CloudWatch Logs
    expect(update?.ProcessingConfiguration?.Processors).toEqual([LAMBDA]);
  });

  it('should not run a processor that is turned off when another one is turned on', async () => {
    mockStream(
      describedStream({
        s3: { ProcessingConfiguration: { Enabled: false, Processors: [LAMBDA] } },
      }),
    );

    const { update } = await saveChange('destination', (loaded) => ({
      ...loaded,
      newLineDelimiter: true,
    }));

    // Firehose has one switch for all of them, and the page shows no function
    expect(update?.ProcessingConfiguration).toEqual({
      Enabled: true,
      Processors: [processor('AppendDelimiterToRecord', { Delimiter: '\\n' })],
    });
  });
});

describe('the log group of a stream', () => {
  const OWN_NAMES = { LogGroupName: '/own/group', LogStreamName: 'own-stream' };

  it('should stay when error logging is turned off, and be used again', async () => {
    const save = (value: boolean) =>
      send('PUT', `/streams/${STREAM_NAME}/error-logging`, { value, loaded: !value });

    mockStream(
      describedStream({ s3: { CloudWatchLoggingOptions: { Enabled: true, ...OWN_NAMES } } }),
    );
    await save(false);
    const [turnedOff] = firehoseMock.commandCalls(UpdateDestinationCommand);
    const off = turnedOff?.args[0].input.ExtendedS3DestinationUpdate?.CloudWatchLoggingOptions;
    // As the page reads it when it is opened again
    mockStream(describedStream({ s3: { CloudWatchLoggingOptions: off } }));
    await save(true);
    const turnedOn = firehoseMock.commandCalls(UpdateDestinationCommand)[1];
    const on = turnedOn?.args[0].input.ExtendedS3DestinationUpdate?.CloudWatchLoggingOptions;

    expect(off).toEqual({ Enabled: false, ...OWN_NAMES });
    expect(on).toEqual({ Enabled: true, ...OWN_NAMES });
  });
});

describe('a stored value that the API would refuse as a new one', () => {
  const bigBuffer = processor('Lambda', { LambdaArn: FUNCTION_ARN, BufferSizeInMBs: '5' });
  const functionByName = processor('Lambda', { LambdaArn: 'clean' });
  const plainDelimiter = processor('RecordDeAggregation', {
    SubRecordType: 'DELIMITED',
    Delimiter: '|',
  });

  it.each([
    ['a Lambda buffer of 5 MB', bigBuffer],
    ['a function by its name', functionByName],
  ])('should not block the decompression: %s', async (_case, stored) => {
    mockStream(processedStream(stored));

    const { status, update } = await saveChange('transformation', (loaded) => ({
      ...loaded,
      decompressesLogs: true,
    }));

    expect(status).toBe(204);
    expect(update?.ProcessingConfiguration?.Processors).toEqual([
      processor('Decompression', { CompressionFormat: 'GZIP' }),
      stored,
    ]);
  });

  it('should not block the buffer size: a delimiter that is not encoded', async () => {
    mockStream(partitionedStream(plainDelimiter));

    const { status, update } = await saveChange('destination', (loaded) => ({
      ...loaded,
      bufferSizeMb: 100,
    }));

    expect(status).toBe(204);
    expect(update).toEqual({ BufferingHints: { SizeInMBs: 100, IntervalInSeconds: 300 } });
  });

  it('should not block the mode of a backup: an interval below a minute', async () => {
    mockStream(
      describedStream({
        http: {
          S3DestinationDescription: {
            RoleARN: ROLE_ARN,
            BucketARN: 'arn:aws:s3:::lake',
            BufferingHints: { SizeInMBs: 5, IntervalInSeconds: 0 },
            CompressionFormat: 'UNCOMPRESSED',
            EncryptionConfiguration: {},
          },
        },
      }),
    );

    const { status } = await saveChange('backup', (loaded) => ({ ...loaded, mode: 'AllData' }));

    expect(status).toBe(204);
  });

  it('should still refuse another value in its place', async () => {
    mockStream(processedStream(bigBuffer));

    const { status } = await saveChange('transformation', (loaded) => ({
      ...loaded,
      lambda: { functionArn: FUNCTION_ARN, bufferSizeMb: 6, bufferIntervalSeconds: null },
    }));

    expect(status).toBe(400);
  });
});

describe('a prefix with a key of the Lambda function', () => {
  const keyedStream = (...processors: Processor[]) =>
    describedStream({
      s3: {
        Prefix: '!{partitionKeyFromLambda:day}/',
        ErrorOutputPrefix: 'failed/!{firehose:error-output-type}/',
        DynamicPartitioningConfiguration: { Enabled: true },
        ProcessingConfiguration: { Enabled: processors.length > 0, Processors: processors },
      },
    });

  it('should keep the function that is needed, also for a page from before', async () => {
    mockStream(keyedStream(LAMBDA));

    const { status, body, update } = await saveChange('transformation', (loaded) => ({
      ...loaded,
      lambda: null,
    }));

    expect(status).toBe(400);
    expect(body.error.message).toContain('"day"');
    expect(update).toBeUndefined();
  });

  it('should be refused when the function is gone in the meantime', async () => {
    mockStream(partitionedStream());

    const { status, body, update } = await saveChange('destination', (loaded) => ({
      ...loaded,
      prefix: '!{partitionKeyFromLambda:day}/',
      errorPrefix: 'failed/!{firehose:error-output-type}/',
    }));

    expect(status).toBe(400);
    expect(body.error.message).toContain('"day"');
    expect(update).toBeUndefined();
  });

  it('should not block another change when it is stored without a function', async () => {
    mockStream(keyedStream());

    const { status } = await saveChange('destination', (loaded) => ({
      ...loaded,
      bufferSizeMb: 100,
    }));

    expect(status).toBe(204);
  });
});

describe('an HTTP endpoint that takes its access key from a secret', () => {
  const SECRET_ARN = 'arn:aws:secretsmanager:us-east-1:000000000000:secret:collector-a1b2c3';

  it('should name the secret and refuse another access key', async () => {
    mockStream(
      describedStream({
        http: { SecretsManagerConfiguration: { Enabled: true, SecretARN: SECRET_ARN } },
      }),
    );
    const { body } = await send('GET', `/streams/${STREAM_NAME}`);

    const { status, body: answer } = await saveChange('destination', (loaded) => ({
      ...loaded,
      accessKey: 'open-sesame',
    }));

    expect(body.stream.destination.secretArn).toBe(SECRET_ARN);
    expect(status).toBe(400);
    expect(answer.error.message).toContain('AWS Secrets Manager');
    expect(firehoseMock.commandCalls(UpdateDestinationCommand)).toHaveLength(0);
  });
});
