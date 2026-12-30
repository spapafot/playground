import {
  DescribeDeliveryStreamCommand,
  type DeliveryStreamDescription,
  FirehoseClient,
  ListTagsForDeliveryStreamCommand,
  type Processor,
  StartDeliveryStreamEncryptionCommand,
  StopDeliveryStreamEncryptionCommand,
  TagDeliveryStreamCommand,
  UntagDeliveryStreamCommand,
  UpdateDestinationCommand,
} from '@aws-sdk/client-firehose';
import {
  GetRoleCommand,
  GetRolePolicyCommand,
  IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createTestRoutes,
  describedStream,
  DESTINATION_ID,
  firehoseError,
  FUNCTION_ARN,
  ROLE_ARN,
  STREAM_NAME,
} from './test-routes.js';

const firehoseMock = mockClient(FirehoseClient);
const iamMock = mockClient(IAMClient);
const send = createTestRoutes();

const LAMBDA: Processor = {
  Type: 'Lambda',
  Parameters: [
    { ParameterName: 'LambdaArn', ParameterValue: FUNCTION_ARN },
    { ParameterName: 'NumberOfRetries', ParameterValue: '5' },
    { ParameterName: 'RoleArn', ParameterValue: ROLE_ARN },
  ],
};
const NEW_LINE: Processor = {
  Type: 'AppendDelimiterToRecord',
  Parameters: [{ ParameterName: 'Delimiter', ParameterValue: '\\n' }],
};

function mockStream(description: DeliveryStreamDescription = describedStream()): void {
  firehoseMock
    .on(DescribeDeliveryStreamCommand)
    .resolves({ DeliveryStreamDescription: description })
    .on(ListTagsForDeliveryStreamCommand)
    .resolves({ Tags: [{ Key: 'team', Value: 'web' }], HasMoreTags: false })
    .on(UpdateDestinationCommand)
    .resolves({});
}

const readStream = async () => (await send('GET', `/streams/${STREAM_NAME}`)).body.stream;
const put = (section: string, body: unknown) =>
  send('PUT', `/streams/${STREAM_NAME}/${section}`, body);
const updates = () =>
  firehoseMock.commandCalls(UpdateDestinationCommand).map(({ args: [command] }) => command.input);

beforeEach(() => {
  firehoseMock.reset();
  iamMock.reset();
  iamMock.on(GetRoleCommand).rejects(firehoseError('NoSuchEntityException'));
});

describe('the destination settings', () => {
  it('should send only what changed, for the version that was just read', async () => {
    mockStream();
    const { destination } = await readStream();

    const { status } = await put('destination', {
      value: { ...destination, compression: 'GZIP', bufferSizeMb: 10 },
      loaded: destination,
    });

    expect(status).toBe(204);
    expect(updates()).toEqual([
      {
        DeliveryStreamName: STREAM_NAME,
        CurrentDeliveryStreamVersionId: '3',
        DestinationId: DESTINATION_ID,
        ExtendedS3DestinationUpdate: {
          CompressionFormat: 'GZIP',
          BufferingHints: { SizeInMBs: 10, IntervalInSeconds: 300 },
        },
      },
    ]);
  });

  it('should keep the Lambda function with its retries when a new line is added', async () => {
    mockStream(
      describedStream({
        s3: { ProcessingConfiguration: { Enabled: true, Processors: [LAMBDA] } },
      }),
    );
    const { destination } = await readStream();

    await put('destination', { value: { ...destination, newLineDelimiter: true } });

    expect(updates()[0]?.ExtendedS3DestinationUpdate).toEqual({
      ProcessingConfiguration: { Enabled: true, Processors: [LAMBDA, NEW_LINE] },
    });
  });

  it('should send nothing when nothing changed', async () => {
    mockStream();
    const { destination } = await readStream();

    const { status } = await put('destination', { value: destination, loaded: destination });

    expect(status).toBe(204);
    expect(updates()).toEqual([]);
  });

  it('should not overwrite a change that was made elsewhere', async () => {
    mockStream();
    const { destination } = await readStream();

    const { status, body } = await put('destination', {
      value: { ...destination, prefix: 'mine/' },
      loaded: { ...destination, prefix: 'before/' },
    });

    expect({ status, code: body.error.code }).toEqual({ status: 409, code: 'ChangedSinceOpened' });
    expect(updates()).toEqual([]);
  });

  it('should answer the same when the change came right before the update', async () => {
    mockStream();
    const { destination } = await readStream();
    firehoseMock
      .on(UpdateDestinationCommand)
      .rejects(firehoseError('ConcurrentModificationException'));

    const { status, body } = await put('destination', {
      value: { ...destination, prefix: 'mine/' },
      loaded: destination,
    });

    expect({ status, code: body.error.code }).toEqual({ status: 409, code: 'ChangedSinceOpened' });
  });

  it('should leave the endpoint alone while only its attributes change', async () => {
    mockStream(describedStream({ http: {} }));
    const { destination } = await readStream();

    await put('destination', { value: { ...destination, attributes: [] }, loaded: destination });
    await put('destination', {
      value: { ...destination, accessKey: 'open-sesame' },
      loaded: destination,
    });

    // Firehose forgets the access key when it gets the endpoint without one
    expect(updates().map((input) => input.HttpEndpointDestinationUpdate)).toEqual([
      { RequestConfiguration: { ContentEncoding: 'GZIP', CommonAttributes: [] } },
      {
        EndpointConfiguration: {
          Url: 'https://collector.example.com/in',
          Name: 'Collector',
          AccessKey: 'open-sesame',
        },
      },
    ]);
  });

  it('should let the role of Playground write to a new bucket, and still to the old one', async () => {
    mockStream();
    iamMock
      .on(GetRoleCommand)
      .resolves({
        Role: {
          Path: '/',
          RoleId: 'role-1',
          CreateDate: new Date(0),
          RoleName: 'delivery',
          Arn: ROLE_ARN,
          Description: 'Created by Playground as the service role of a Firehose stream',
        },
      })
      .on(GetRolePolicyCommand)
      .resolves({ RoleName: 'delivery', PolicyName: 'p', PolicyDocument: '%7B%7D' });
    firehoseMock.on(UpdateDestinationCommand).rejects(firehoseError('InvalidArgumentException'));
    const { destination } = await readStream();

    await put('destination', { value: { ...destination, bucket: 'archive' } });

    const documents = iamMock
      .commandCalls(PutRolePolicyCommand)
      .map(({ args: [command] }) => command.input.PolicyDocument ?? '');
    expect(documents[0]).toContain('arn:aws:s3:::lake/*');
    expect(documents[0]).toContain('arn:aws:s3:::archive/*');
    // Back to what it was, because Firehose refused the update
    expect(documents[1]).toBe('{}');
  });
});

describe('the other sections', () => {
  it('should turn the transformation off and keep the new line', async () => {
    mockStream(
      describedStream({
        s3: { ProcessingConfiguration: { Enabled: true, Processors: [LAMBDA, NEW_LINE] } },
      }),
    );
    const { transformation } = await readStream();

    await put('transformation', {
      value: { ...transformation, lambda: null },
      loaded: transformation,
    });

    expect(updates()[0]?.ExtendedS3DestinationUpdate).toEqual({
      ProcessingConfiguration: { Enabled: true, Processors: [NEW_LINE] },
    });
  });

  it('should turn processing off when no processor is left', async () => {
    mockStream(
      describedStream({
        s3: { ProcessingConfiguration: { Enabled: true, Processors: [LAMBDA] } },
      }),
    );
    const { transformation } = await readStream();

    await put('transformation', { value: { ...transformation, lambda: null } });

    expect(updates()[0]?.ExtendedS3DestinationUpdate).toEqual({
      ProcessingConfiguration: { Enabled: false, Processors: [] },
    });
  });

  it('should give a new backup the role of the stream', async () => {
    mockStream();
    const settings = {
      bucket: 'archive',
      prefix: 'raw/',
      errorPrefix: '',
      bufferSizeMb: 5,
      bufferIntervalSeconds: 300,
      compression: 'GZIP',
      kmsKeyArn: null,
    };

    await put('backup', {
      value: { mode: 'Enabled', settings },
      loaded: { mode: 'Disabled', settings: null },
    });

    expect(updates()[0]?.ExtendedS3DestinationUpdate).toMatchObject({
      S3BackupMode: 'Enabled',
      S3BackupUpdate: { RoleARN: ROLE_ARN, BucketARN: 'arn:aws:s3:::archive', Prefix: 'raw/' },
    });
  });

  it('should change the backup of an HTTP endpoint under its own names', async () => {
    mockStream(describedStream({ http: {} }));
    const { backup } = await readStream();

    await put('backup', {
      value: { mode: 'AllData', settings: { ...backup.settings, prefix: 'raw/' } },
      loaded: backup,
    });

    expect(updates()[0]?.HttpEndpointDestinationUpdate).toEqual({
      S3BackupMode: 'AllData',
      S3Update: { Prefix: 'raw/' },
    });
  });

  it('should name the log group when error logging is turned on', async () => {
    mockStream();

    await put('error-logging', { value: true, loaded: false });

    expect(updates()[0]?.ExtendedS3DestinationUpdate).toEqual({
      CloudWatchLoggingOptions: {
        Enabled: true,
        LogGroupName: `/aws/kinesisfirehose/${STREAM_NAME}`,
        LogStreamName: 'DestinationDelivery',
      },
    });
  });

  it('should use a new role for the delivery, the backup and the function', async () => {
    const newRole = 'arn:aws:iam::000000000000:role/other';
    mockStream(
      describedStream({
        s3: {
          ProcessingConfiguration: { Enabled: true, Processors: [LAMBDA] },
          S3BackupMode: 'Enabled',
          S3BackupDescription: {
            RoleARN: ROLE_ARN,
            BucketARN: 'arn:aws:s3:::lake',
            BufferingHints: {},
            CompressionFormat: 'UNCOMPRESSED',
            EncryptionConfiguration: {},
          },
        },
      }),
    );

    await put('service-role', { value: newRole, loaded: ROLE_ARN });

    const update = updates()[0]?.ExtendedS3DestinationUpdate;
    expect(update).toMatchObject({ RoleARN: newRole, S3BackupUpdate: { RoleARN: newRole } });
    expect(JSON.stringify(update?.ProcessingConfiguration)).not.toContain(ROLE_ARN);
  });

  it('should refuse a stream with a destination that Playground does not know', async () => {
    mockStream(
      describedStream(
        {},
        { Destinations: [{ DestinationId: 'd', SplunkDestinationDescription: {} }] },
      ),
    );

    const { status, body } = await put('error-logging', { value: true });

    expect(status).toBe(400);
    expect(body.error.message).toContain('Splunk');
  });

  it('should start, change and stop the encryption', async () => {
    const keyArn = 'arn:aws:kms:us-east-1:000000000000:key/1a2b';
    mockStream();
    await put('encryption', { value: { isEnabled: true, keyArn: null } });
    mockStream(
      describedStream(
        {},
        { DeliveryStreamEncryptionConfiguration: { Status: 'ENABLED', KeyType: 'AWS_OWNED_CMK' } },
      ),
    );
    const enabled = { isEnabled: true, keyArn: null };
    await put('encryption', { value: enabled, loaded: enabled });
    await put('encryption', { value: { isEnabled: true, keyArn }, loaded: enabled });
    await put('encryption', { value: { isEnabled: false, keyArn: null }, loaded: enabled });

    expect(
      firehoseMock
        .commandCalls(StartDeliveryStreamEncryptionCommand)
        .map(({ args: [command] }) => command.input.DeliveryStreamEncryptionConfigurationInput),
    ).toEqual([{ KeyType: 'AWS_OWNED_CMK' }, { KeyType: 'CUSTOMER_MANAGED_CMK', KeyARN: keyArn }]);
    expect(firehoseMock.commandCalls(StopDeliveryStreamEncryptionCommand)).toHaveLength(1);
  });

  it('should save only the tags that changed', async () => {
    mockStream();

    await put('tags', { tags: { stage: 'test' }, loaded: { team: 'web' } });

    expect(firehoseMock.commandCalls(UntagDeliveryStreamCommand)[0]?.args[0].input.TagKeys).toEqual(
      ['team'],
    );
    expect(firehoseMock.commandCalls(TagDeliveryStreamCommand)[0]?.args[0].input.Tags).toEqual([
      { Key: 'stage', Value: 'test' },
    ]);
  });
});
