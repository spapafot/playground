import {
  CreateDeliveryStreamCommand,
  DeleteDeliveryStreamCommand,
  DescribeDeliveryStreamCommand,
  FirehoseClient,
  ListTagsForDeliveryStreamCommand,
  UpdateDestinationCommand,
} from '@aws-sdk/client-firehose';
import {
  DeleteRolePolicyCommand,
  GetRoleCommand,
  GetRolePolicyCommand,
  IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { DescribeStreamSummaryCommand, KinesisClient } from '@aws-sdk/client-kinesis';
import { DescribeKeyCommand, KMSClient } from '@aws-sdk/client-kms';
import { GetBucketEncryptionCommand, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createTestRoutes,
  describedStream,
  firehoseError,
  FUNCTION_ARN,
  PLAYGROUND_ROLE,
  POLICY_NAME,
  ROLE_ARN,
  S3_DESTINATION,
  STREAM_NAME,
} from './test-routes.js';

const firehoseMock = mockClient(FirehoseClient);
const iamMock = mockClient(IAMClient);
const kinesisMock = mockClient(KinesisClient);
const kmsMock = mockClient(KMSClient);
const s3Mock = mockClient(S3Client);
const send = createTestRoutes();

const NEW_ROLE_ARN = 'arn:aws:iam::000000000000:role/second';
const SOURCE_ARN = 'arn:aws:kinesis:us-east-1:000000000000:stream/clicks';
const roleArn = (name: string) => `arn:aws:iam::000000000000:role/${name}`;
const keyArn = (id: string) => `arn:aws:kms:us-east-1:000000000000:key/${id}`;

/** A stream whose backup and function have a role of their own. */
const STREAM = describedStream({
  s3: {
    ProcessingConfiguration: {
      Enabled: true,
      Processors: [
        {
          Type: 'Lambda',
          Parameters: [
            { ParameterName: 'LambdaArn', ParameterValue: FUNCTION_ARN },
            { ParameterName: 'RoleArn', ParameterValue: roleArn('for-function') },
          ],
        },
      ],
    },
    S3BackupMode: 'Enabled',
    S3BackupDescription: {
      RoleARN: roleArn('for-backup'),
      BucketARN: 'arn:aws:s3:::archive',
      BufferingHints: { SizeInMBs: 5, IntervalInSeconds: 300 },
      CompressionFormat: 'UNCOMPRESSED',
      EncryptionConfiguration: { NoEncryptionConfig: 'NoEncryption' },
    },
  },
});

const FROM_KINESIS = describedStream(
  {},
  {
    Source: {
      KinesisStreamSourceDescription: { KinesisStreamARN: SOURCE_ARN, RoleARN: ROLE_ARN },
    },
  },
);

const deletedPolicies = () =>
  iamMock.commandCalls(DeleteRolePolicyCommand).map(({ args: [command] }) => command.input);

interface Statement {
  Action: string[];
  Resource: string[];
}

/** The permissions that a role got last. */
function permissionsOf(roleName: string): Statement[] {
  const inputs = iamMock
    .commandCalls(PutRolePolicyCommand)
    .map(({ args: [command] }) => command.input)
    .filter((input) => input.RoleName === roleName);
  return JSON.parse(inputs.at(-1)?.PolicyDocument ?? '{}').Statement;
}

beforeEach(() => {
  for (const mock of [firehoseMock, iamMock, kinesisMock, kmsMock, s3Mock]) mock.reset();
  firehoseMock
    .on(DescribeDeliveryStreamCommand)
    .resolves({ DeliveryStreamDescription: STREAM })
    .on(ListTagsForDeliveryStreamCommand)
    .resolves({ Tags: [], HasMoreTags: false })
    .on(UpdateDestinationCommand)
    .resolves({})
    .on(CreateDeliveryStreamCommand)
    .resolves({})
    .on(DeleteDeliveryStreamCommand)
    .resolves({});
  iamMock
    .on(GetRoleCommand)
    .resolves({ Role: PLAYGROUND_ROLE })
    .on(GetRolePolicyCommand)
    .resolves({ RoleName: 'r', PolicyName: POLICY_NAME, PolicyDocument: '%7B%7D' });
  s3Mock.on(GetBucketEncryptionCommand).resolves({});
});

describe('the permissions that Playground gave the roles of a stream', () => {
  const saveRole = () =>
    send('PUT', `/streams/${STREAM_NAME}/service-role`, {
      value: NEW_ROLE_ARN,
      loaded: ROLE_ARN,
    });

  it('should go away with the stream, from every role that it has', async () => {
    const { status } = await send('DELETE', `/streams/${STREAM_NAME}`);

    expect(status).toBe(204);
    expect(deletedPolicies()).toEqual(
      ['delivery', 'for-backup', 'for-function'].map((name) => ({
        RoleName: name,
        PolicyName: POLICY_NAME,
      })),
    );
  });

  it('should be apart for each stream, also when only the case of the name differs', async () => {
    const longest = 'x'.repeat(64);
    for (const streamName of ['orders', 'Orders', longest]) {
      firehoseMock.on(DescribeDeliveryStreamCommand).resolves({
        DeliveryStreamDescription: describedStream({}, { DeliveryStreamName: streamName }),
      });
      await send('DELETE', `/streams/${streamName}`);
    }

    // IAM ignores the case, and takes 128 characters
    const names = deletedPolicies().map(({ PolicyName: name = '' }) => name.toLowerCase());
    expect(new Set(names).size).toBe(3);
    expect(Math.max(...names.map((name) => name.length))).toBeLessThanOrEqual(128);
  });

  it('should stay when the stream is not deleted', async () => {
    firehoseMock.on(DeleteDeliveryStreamCommand).rejects(firehoseError('ResourceInUseException'));

    const { status } = await send('DELETE', `/streams/${STREAM_NAME}`);

    expect(status).toBe(409);
    expect(deletedPolicies()).toEqual([]);
  });

  it('should leave a role alone that Playground did not make', async () => {
    iamMock.on(GetRoleCommand).resolves({ Role: { ...PLAYGROUND_ROLE, Description: 'Own' } });

    await send('DELETE', `/streams/${STREAM_NAME}`);

    expect(deletedPolicies()).toEqual([]);
  });

  it('should delete the stream also when a policy stays', async () => {
    iamMock.on(DeleteRolePolicyCommand).rejects(firehoseError('ServiceFailureException'));

    const { status } = await send('DELETE', `/streams/${STREAM_NAME}`);

    expect(status).toBe(204);
    expect(deletedPolicies()).toHaveLength(3);
  });

  it('should move to a new role, which then does everything', async () => {
    const { status } = await saveRole();

    expect(status).toBe(204);
    expect(permissionsOf('second').map(({ Resource }) => Resource)).toEqual([
      [
        'arn:aws:s3:::lake',
        'arn:aws:s3:::lake/*',
        'arn:aws:s3:::archive',
        'arn:aws:s3:::archive/*',
      ],
      [FUNCTION_ARN],
    ]);
    expect(deletedPolicies().map(({ RoleName: name }) => name)).toEqual([
      'delivery',
      'for-backup',
      'for-function',
    ]);
  });

  it('should stay with the old role when Firehose refuses the new one', async () => {
    firehoseMock.on(UpdateDestinationCommand).rejects(firehoseError('InvalidArgumentException'));
    iamMock
      .on(GetRolePolicyCommand, { RoleName: 'second' })
      .rejects(firehoseError('NoSuchEntityException'));

    await saveRole();

    expect(deletedPolicies().map(({ RoleName: name }) => name)).toEqual(['second']);
  });

  it('should leave the old role what it needs to read the source', async () => {
    firehoseMock
      .on(DescribeDeliveryStreamCommand)
      .resolves({ DeliveryStreamDescription: FROM_KINESIS });
    kinesisMock.on(DescribeStreamSummaryCommand).resolves({});

    await saveRole();

    expect(permissionsOf('delivery').map(({ Resource }) => Resource)).toEqual([[SOURCE_ARN]]);
    expect(deletedPolicies()).toEqual([]);
  });

  it('should name a function by its ARN when the stream has only its name', async () => {
    firehoseMock.on(DescribeDeliveryStreamCommand).resolves({
      DeliveryStreamDescription: describedStream({
        s3: {
          ProcessingConfiguration: {
            Enabled: true,
            Processors: [
              {
                Type: 'Lambda',
                Parameters: [{ ParameterName: 'LambdaArn', ParameterValue: 'clean:live' }],
              },
            ],
          },
        },
      }),
    });

    await saveRole();

    expect(permissionsOf('second').at(-1)?.Resource).toEqual([
      'arn:aws:lambda:us-east-1:000000000000:function:clean:live',
    ]);
  });
});

describe('the keys that a role may use', () => {
  const createStream = (destination: object, sourceStreamArn: string | null = null) =>
    send('POST', '/streams', {
      name: STREAM_NAME,
      roleArn: ROLE_ARN,
      sourceStreamArn,
      destination: {
        type: 'S3',
        bucket: 'lake',
        prefix: '',
        errorPrefix: '',
        bufferSizeMb: 5,
        bufferIntervalSeconds: 300,
        compression: 'UNCOMPRESSED',
        kmsKeyArn: null,
        fileExtension: '',
        timeZone: 'UTC',
        newLineDelimiter: false,
        isPartitioned: false,
        partitioningRetrySeconds: null,
        deaggregation: null,
        partitionQuery: null,
        ...destination,
      },
      transformation: { lambda: null, decompressesLogs: false, extractsMessages: false },
      backup: { mode: 'Disabled', settings: null },
      hasErrorLogging: false,
    });

  const keyPermissions = () =>
    permissionsOf('delivery').filter(({ Action: [first] }) => first?.startsWith('kms:'));

  function mockKey(id: string, manager: 'AWS' | 'CUSTOMER' = 'CUSTOMER') {
    kmsMock.on(DescribeKeyCommand, { KeyId: id }).resolves({
      KeyMetadata: { KeyId: 'any', Arn: keyArn(id.split('/').at(-1) ?? ''), KeyManager: manager },
    });
  }

  function mockBucketKey(id: string | undefined) {
    s3Mock.on(GetBucketEncryptionCommand, { Bucket: 'lake' }).resolves({
      ServerSideEncryptionConfiguration: {
        Rules: [
          {
            ApplyServerSideEncryptionByDefault: { SSEAlgorithm: 'aws:kms', KMSMasterKeyID: id },
          },
        ],
      },
    });
  }

  it('should have the default key of the bucket and the key of the source', async () => {
    mockBucketKey('alias/lake');
    mockKey('alias/lake');
    mockKey('alias/clicks');
    kinesisMock.on(DescribeStreamSummaryCommand, { StreamARN: SOURCE_ARN }).resolves({
      StreamDescriptionSummary: { KeyId: 'alias/clicks' } as never,
    });

    await createStream({}, SOURCE_ARN);

    expect(keyPermissions()).toEqual([
      {
        Effect: 'Allow',
        Action: ['kms:Decrypt', 'kms:GenerateDataKey'],
        Resource: [keyArn('lake')],
      },
      { Effect: 'Allow', Action: ['kms:Decrypt'], Resource: [keyArn('clicks')] },
    ]);
  });

  it('should have the key of the delivery instead of that of the bucket', async () => {
    mockBucketKey('alias/lake');
    mockKey('alias/lake');
    mockKey(keyArn('own'));

    await createStream({ kmsKeyArn: keyArn('own') });

    expect(keyPermissions().map(({ Resource }) => Resource)).toEqual([[keyArn('own')]]);
  });

  it.each([
    ['of AWS', 'alias/aws/s3', () => mockKey('alias/aws/s3', 'AWS')],
    ['that is not named', undefined, () => undefined],
    [
      'that is gone',
      'alias/gone',
      () => kmsMock.on(DescribeKeyCommand).rejects(firehoseError('NotFoundException')),
    ],
  ] as Array<[string, string | undefined, () => void]>)(
    'should leave out a key %s',
    async (_case, id, mockIt) => {
      mockBucketKey(id);
      mockIt();

      const { status } = await createStream({});

      expect(status).toBe(201);
      expect(keyPermissions()).toEqual([]);
    },
  );

  it('should not stop at a bucket that does not exist, which Firehose itself refuses', async () => {
    s3Mock.on(GetBucketEncryptionCommand).rejects(firehoseError('NoSuchBucket'));

    expect((await createStream({ bucket: 'nowhere' })).status).toBe(201);
  });
});

describe('the roles of a stream', () => {
  it('should be told apart, so the page can say which ones a save replaces', async () => {
    const { body } = await send('GET', `/streams/${STREAM_NAME}`);

    expect(body.stream).toMatchObject({
      roleArn: S3_DESTINATION.RoleARN,
      backupRoleArn: roleArn('for-backup'),
      functionRoleArn: roleArn('for-function'),
    });
  });
});
