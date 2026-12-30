import {
  CloudWatchLogsClient,
  CreateLogGroupCommand,
  CreateLogStreamCommand,
  DeleteLogGroupCommand,
  FilterLogEventsCommand,
  PutLogEventsCommand,
  PutSubscriptionFilterCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import {
  CreateDeliveryStreamCommand,
  DescribeDeliveryStreamCommand,
  type ExtendedS3DestinationConfiguration,
  FirehoseClient,
  type Processor,
  type ProcessorParameterName,
  type ProcessorType,
} from '@aws-sdk/client-firehose';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  ListRolePoliciesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import {
  CreateStreamCommand,
  DeleteStreamCommand,
  DescribeStreamSummaryCommand,
  KinesisClient,
  PutRecordCommand,
} from '@aws-sdk/client-kinesis';
import {
  AddPermissionCommand,
  CreateFunctionCommand,
  CreateFunctionUrlConfigCommand,
  DeleteFunctionCommand,
  GetFunctionConfigurationCommand,
  LambdaClient,
} from '@aws-sdk/client-lambda';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { strToU8, zipSync } from 'fflate';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { CreateFirehoseStreamInput } from './create-stream-service.js';
import type { BackupDto, S3DeliveryDto, S3DestinationDto } from './destination.js';
import type { FirehoseStreamDetailsDto } from './streams-service.js';

const TIMEOUT_MS = 120_000;
const WAIT = { timeout: 40_000, interval: 300 };
/** For what waits in the buffer of a backup, which is a minute at least. */
const BACKUP_WAIT = { timeout: 80_000, interval: 500 };
const HOUR_MS = 3_600_000;

/**
 * As a transformation it writes the text in capitals and fails for a record with "broken". As an
 * HTTP endpoint it answers what Firehose expects, and refuses a wrong access key.
 */
const FUNCTION_SOURCE = `
exports.handler = async (event) => {
  if (event.records) {
    return { records: event.records.map(({ recordId, data }) => {
      const text = Buffer.from(data, 'base64').toString();
      return text.includes('broken')
        ? { recordId, result: 'ProcessingFailed', data }
        : { recordId, result: 'Ok', data: Buffer.from(text.toUpperCase()).toString('base64') };
    }) };
  }
  const { requestId, records } = JSON.parse(event.body);
  const isAllowed = event.headers['x-amz-firehose-access-key'] === 'open-sesame';
  for (const { data } of records) {
    console.log(isAllowed ? 'accepted' : 'refused', Buffer.from(data, 'base64').toString());
  }
  return {
    statusCode: isAllowed ? 200 : 403,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId, timestamp: Date.now() }),
  };
};
`;

const app = liveApp();
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const getKinesis = clients.provider('live-fh-kinesis', (base) => new KinesisClient(base));
const getLambda = clients.provider('live-fh-lambda', (base) => new LambdaClient(base));
const getLogs = clients.provider('live-fh-logs', (base) => new CloudWatchLogsClient(base));
const getFirehose = clients.provider('live-fh-firehose', (base) => new FirehoseClient(base));
const getIam = clients.provider('live-fh-iam', (base) => new IAMClient(base));

const name = uniqueName('pg-fh-live');
const bucket = name;
const otherBucket = `${name}-b`;
const roleName = `${name}-role`;
const functionRoleName = `${name}-fn`;
const functionLogGroup = `/aws/lambda/${name}`;
const LOGS_POLICY = { RoleName: functionRoleName, PolicyName: 'logs' };
const createdStreams: string[] = [];
let roleArn = '';
let functionArn = '';
let functionUrl = '';

async function call(method: string, path: string, body?: unknown): Promise<Response> {
  return app.request(`/api/firehose${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function send<Body = void>(method: string, path: string, body?: unknown): Promise<Body> {
  const response = await call(method, path, body);
  const text = await response.text();
  expect(response.ok, `${method} ${path}: ${response.status} ${text}`).toBe(true);
  return (text ? JSON.parse(text) : undefined) as Body;
}

async function readStream(streamName: string): Promise<FirehoseStreamDetailsDto> {
  return (await send<{ stream: FirehoseStreamDetailsDto }>('GET', `/streams/${streamName}`)).stream;
}

/** Puts each text as one record. */
async function put(streamName: string, ...records: string[]): Promise<void> {
  expect(await send('POST', `/streams/${streamName}/records`, { records })).toEqual({
    result: { failedCount: 0, failure: null },
  });
}

async function readObject(bucketName: string, key: string): Promise<string> {
  const { Body } = await clients.s3().send(new GetObjectCommand({ Bucket: bucketName, Key: key }));
  return (await Body?.transformToString()) ?? '';
}

async function listKeys(bucketName: string, prefix = ''): Promise<string[]> {
  const { Contents = [] } = await clients
    .s3()
    .send(new ListObjectsV2Command({ Bucket: bucketName, Prefix: prefix }));
  return Contents.map(({ Key = '' }) => Key);
}

/** Waits for the first object below a prefix and returns its key and its text. */
async function firstObject(prefix: string, { bucketName = bucket, wait = WAIT } = {}) {
  const key = await vi.waitFor(async () => {
    const [first] = await listKeys(bucketName, prefix);
    expect(first, `an object below ${prefix}, not ${await listKeys(bucketName)}`).toBeDefined();
    return first ?? '';
  }, wait);
  return { key, text: await readObject(bucketName, key) };
}

/** What the endpoint wrote about a record. Firehose delivers with the settings of that moment. */
async function waitForEndpoint(message: string): Promise<void> {
  await vi.waitFor(async () => {
    const { events = [] } = await getLogs().send(
      new FilterLogEventsCommand({
        logGroupName: functionLogGroup,
        filterPattern: JSON.stringify(message),
      }),
    );
    expect(events).not.toEqual([]);
  }, WAIT);
}

const delivery = (prefix: string): S3DeliveryDto => ({
  bucket,
  prefix,
  errorPrefix: '',
  bufferSizeMb: 1,
  bufferIntervalSeconds: 0,
  compression: 'UNCOMPRESSED',
  kmsKeyArn: null,
});

const s3Destination = (
  prefix: string,
  changes: Partial<S3DestinationDto> = {},
): S3DestinationDto => ({
  type: 'S3',
  ...delivery(prefix),
  fileExtension: '',
  timeZone: 'UTC',
  newLineDelimiter: false,
  isPartitioned: false,
  partitioningRetrySeconds: null,
  deaggregation: null,
  partitionQuery: null,
  ...changes,
});

/** Firehose takes no shorter interval for a backup. */
const backupTo = (prefix: string): S3DeliveryDto => ({
  ...delivery(prefix),
  bufferIntervalSeconds: 60,
});

const NO_BACKUP: BackupDto = { mode: 'Disabled', settings: null };

async function createStream(
  suffix: string,
  changes: Partial<CreateFirehoseStreamInput> = {},
): Promise<string> {
  const streamName = `${name}-${suffix}`;
  createdStreams.push(streamName);
  await send('POST', '/streams', {
    name: streamName,
    roleArn,
    sourceStreamArn: null,
    destination: s3Destination(`${suffix}/`),
    transformation: { lambda: null, decompressesLogs: false, extractsMessages: false },
    backup: NO_BACKUP,
    hasErrorLogging: true,
    ...changes,
  });
  await waitUntilActive(streamName);
  return streamName;
}

async function waitUntilActive(streamName: string): Promise<void> {
  await vi.waitFor(async () => expect((await readStream(streamName)).status).toBe('ACTIVE'), WAIT);
}

const processor = (
  type: ProcessorType,
  parameters: Partial<Record<ProcessorParameterName, string>>,
): Processor => ({
  Type: type,
  Parameters: Object.entries(parameters).map(([parameter, value]) => ({
    ParameterName: parameter as ProcessorParameterName,
    ParameterValue: value,
  })),
});

/** As another tool does it, with settings that Playground itself wouldn't send. */
async function createStreamElsewhere(
  suffix: string,
  changes: Partial<ExtendedS3DestinationConfiguration>,
): Promise<string> {
  const streamName = `${name}-${suffix}`;
  createdStreams.push(streamName);
  await getFirehose().send(
    new CreateDeliveryStreamCommand({
      DeliveryStreamName: streamName,
      ExtendedS3DestinationConfiguration: {
        RoleARN: roleArn,
        BucketARN: `arn:aws:s3:::${bucket}`,
        ...changes,
      },
    }),
  );
  await waitUntilActive(streamName);
  return streamName;
}

async function describeDestination(streamName: string) {
  const { DeliveryStreamDescription: stream } = await getFirehose().send(
    new DescribeDeliveryStreamCommand({ DeliveryStreamName: streamName }),
  );
  return stream?.Destinations?.[0]?.ExtendedS3DestinationDescription;
}

/** A role that `service` can assume, with one policy that allows `action` everywhere. */
async function createRole(
  policy: { RoleName: string; PolicyName: string },
  service: string,
  action: string,
): Promise<string> {
  const { Role: role } = await getIam().send(
    new CreateRoleCommand({
      RoleName: policy.RoleName,
      AssumeRolePolicyDocument: JSON.stringify({
        Version: '2012-10-17',
        Statement: [{ Effect: 'Allow', Principal: { Service: service }, Action: 'sts:AssumeRole' }],
      }),
    }),
  );
  await getIam().send(
    new PutRolePolicyCommand({
      ...policy,
      PolicyDocument: JSON.stringify({
        Version: '2012-10-17',
        Statement: [{ Effect: 'Allow', Action: action, Resource: '*' }],
      }),
    }),
  );
  return role?.Arn ?? '';
}

async function deleteRole(policy: { RoleName: string; PolicyName: string }): Promise<void> {
  // IAM refuses this while the role has another policy
  await getIam().send(new DeleteRolePolicyCommand(policy));
  await getIam().send(new DeleteRoleCommand({ RoleName: policy.RoleName }));
}

async function listPolicies(role: string): Promise<string[]> {
  const { PolicyNames: names = [] } = await getIam().send(
    new ListRolePoliciesCommand({ RoleName: role }),
  );
  return names;
}

/** Those of one stream. Its policy ends with a hash of the name. */
async function listPoliciesOf(streamName: string, role: string): Promise<string[]> {
  const names = await listPolicies(role);
  return names.filter((policyName) => policyName.startsWith(`PlaygroundFirehose-${streamName}-`));
}

async function createFunction(): Promise<void> {
  const functionRoleArn = await createRole(LOGS_POLICY, 'lambda.amazonaws.com', 'logs:*');
  const { FunctionArn: arn = '' } = await getLambda().send(
    new CreateFunctionCommand({
      FunctionName: name,
      Runtime: 'nodejs22.x',
      Handler: 'index.handler',
      Role: functionRoleArn,
      Code: { ZipFile: zipSync({ 'index.js': strToU8(FUNCTION_SOURCE) }) },
    }),
  );
  functionArn = `${arn}:$LATEST`;
  await vi.waitFor(async () => {
    const { State: state } = await getLambda().send(
      new GetFunctionConfigurationCommand({ FunctionName: name }),
    );
    expect(state).toBe('Active');
  }, WAIT);
  const { FunctionUrl: url = '' } = await getLambda().send(
    new CreateFunctionUrlConfigCommand({ FunctionName: name, AuthType: 'NONE' }),
  );
  functionUrl = url;
  // A public URL needs both
  const permissions = [
    { StatementId: 'url', Action: 'lambda:InvokeFunctionUrl', FunctionUrlAuthType: 'NONE' },
    { StatementId: 'invoke', Action: 'lambda:InvokeFunction', InvokedViaFunctionUrl: true },
  ] as const;
  for (const permission of permissions) {
    await getLambda().send(
      new AddPermissionCommand({ FunctionName: name, Principal: '*', ...permission }),
    );
  }
}

async function emptyAndDeleteBucket(bucketName: string): Promise<void> {
  const keys = await listKeys(bucketName);
  if (keys.length > 0) {
    await clients.s3().send(
      new DeleteObjectsCommand({
        Bucket: bucketName,
        Delete: { Objects: keys.map((key) => ({ Key: key })) },
      }),
    );
  }
  await clients.s3().send(new DeleteBucketCommand({ Bucket: bucketName }));
}

describeLive('Amazon Data Firehose against the emulator', () => {
  beforeAll(async () => {
    for (const bucketName of [bucket, otherBucket]) {
      await clients.s3().send(new CreateBucketCommand({ Bucket: bucketName }));
    }
    await createFunction();
    const { role } = await send<{ role: { arn: string } }>('POST', '/service-roles', { roleName });
    roleArn = role.arn;
  }, TIMEOUT_MS);

  afterAll(async () => {
    for (const streamName of createdStreams) await call('DELETE', `/streams/${streamName}`);
    // Firehose may still write what its buffers hold
    await vi.waitFor(async () => {
      const { streams } = await send<{ streams: Array<{ name: string }> }>('GET', '/streams');
      expect(streams.filter((stream) => createdStreams.includes(stream.name))).toEqual([]);
    }, WAIT);
    await call('DELETE', `/service-roles/${roleName}`);
    await getLambda().send(new DeleteFunctionCommand({ FunctionName: name }));
    await deleteRole(LOGS_POLICY);
    await getLogs()
      .send(new DeleteLogGroupCommand({ logGroupName: functionLogGroup }))
      .catch(() => undefined);
    for (const bucketName of [bucket, otherBucket]) await emptyAndDeleteBucket(bucketName);
  }, TIMEOUT_MS);

  it(
    'should deliver a record from a Kinesis data stream into the bucket',
    async () => {
      const dataStream = `${name}-source`;
      await getKinesis().send(new CreateStreamCommand({ StreamName: dataStream, ShardCount: 1 }));
      const sourceStreamArn = await vi.waitFor(async () => {
        const { StreamDescriptionSummary: summary } = await getKinesis().send(
          new DescribeStreamSummaryCommand({ StreamName: dataStream }),
        );
        expect(summary?.StreamStatus).toBe('ACTIVE');
        return summary?.StreamARN ?? '';
      }, WAIT);
      try {
        const streamName = await createStream('kinesis', { sourceStreamArn });
        await getKinesis().send(
          new PutRecordCommand({
            StreamName: dataStream,
            PartitionKey: 'visitor',
            Data: strToU8('from kinesis'),
          }),
        );

        expect((await firstObject('kinesis/')).text).toBe('from kinesis');
        expect((await readStream(streamName)).kinesisSource).toEqual({
          streamArn: sourceStreamArn,
          roleArn,
        });
      } finally {
        await getKinesis().send(new DeleteStreamCommand({ StreamName: dataStream }));
      }
    },
    TIMEOUT_MS,
  );

  it(
    'should transform records, keep the source and put a failed one under the error prefix',
    async () => {
      const streamName = await createStream('lambda', {
        destination: s3Destination('lambda/', {
          errorPrefix: 'lambda-errors/!{firehose:error-output-type}/',
          newLineDelimiter: true,
        }),
        transformation: {
          lambda: { functionArn, bufferSizeMb: 1, bufferIntervalSeconds: 0 },
          decompressesLogs: false,
          extractsMessages: false,
        },
        backup: {
          mode: 'Enabled',
          settings: backupTo('lambda-source/'),
        },
      });
      await put(streamName, 'first', 'second', 'broken');

      expect((await firstObject('lambda/')).text.trim().split('\n')).toEqual(['FIRST', 'SECOND']);
      const failed = await firstObject('lambda-errors/processing-failed/');
      expect(JSON.parse(failed.text.trim().split('\n')[0] ?? '')).toMatchObject({
        rawData: Buffer.from('broken').toString('base64'),
      });
      expect(await readStream(streamName)).toMatchObject({
        transformation: { lambda: { functionArn, bufferSizeMb: 1, bufferIntervalSeconds: 0 } },
        destination: { newLineDelimiter: true, prefix: 'lambda/' },
        backup: { mode: 'Enabled', settings: { prefix: 'lambda-source/' } },
        errorLogging: { isEnabled: true, logGroupName: `/aws/kinesisfirehose/${streamName}` },
      });

      // Without the function, and with everything else as before
      const { transformation } = await readStream(streamName);
      await send('PUT', `/streams/${streamName}/transformation`, {
        value: { ...transformation, lambda: null },
        loaded: transformation,
      });
      expect(await readStream(streamName)).toMatchObject({
        transformation: { lambda: null },
        destination: { newLineDelimiter: true },
      });
    },
    TIMEOUT_MS,
  );

  it(
    'should sort records by the keys of a jq expression',
    async () => {
      // As the form writes them: jq takes the last three only in quotation marks
      const partitionQuery = '{"team":.team,"1st":.first,"day-of":.day,"def":.kind}';
      const prefix =
        'parts/!{partitionKeyFromQuery:team}/!{partitionKeyFromQuery:1st}-!{partitionKeyFromQuery:day-of}-!{partitionKeyFromQuery:def}/';
      const streamName = await createStream('parts', {
        destination: s3Destination(prefix, {
          errorPrefix: 'parts-errors/!{firehose:error-output-type}/',
          bufferSizeMb: 64,
          bufferIntervalSeconds: 60,
          isPartitioned: true,
          partitioningRetrySeconds: 10,
          deaggregation: { type: 'JSON' },
          partitionQuery,
        }),
      });
      await put(
        streamName,
        '{"team":"web","first":1,"day":"mon","kind":"a"}{"team":"data","first":2,"day":"tue","kind":"b"}',
      );

      expect((await readStream(streamName)).destination).toMatchObject({
        isPartitioned: true,
        partitioningRetrySeconds: 10,
        deaggregation: { type: 'JSON' },
        partitionQuery,
      });
      expect((await firstObject('parts/web/1-mon-a/')).text).toContain('"web"');
      expect((await firstObject('parts/data/2-tue-b/')).text).toContain('"data"');
    },
    TIMEOUT_MS,
  );

  it(
    'should deliver to an HTTP endpoint and back up what it refuses',
    async () => {
      const streamName = await createStream('http', {
        destination: {
          type: 'HttpEndpoint',
          url: functionUrl,
          endpointName: 'Collector',
          accessKey: 'open-sesame',
          contentEncoding: 'NONE',
          attributes: [{ name: 'stage', value: 'test' }],
          retrySeconds: 0,
          bufferSizeMb: 1,
          bufferIntervalSeconds: 0,
        } as CreateFirehoseStreamInput['destination'],
        backup: {
          mode: 'FailedDataOnly',
          settings: { ...backupTo('http/'), errorPrefix: 'http-errors/' },
        },
      });
      await put(streamName, 'first');
      await waitForEndpoint('accepted first');
      const { destination } = await readStream(streamName);
      // Another setting keeps the key, and another name without the key drops it
      await send('PUT', `/streams/${streamName}/destination`, {
        value: { ...destination, contentEncoding: 'NONE', attributes: [] },
        loaded: destination,
      });
      await put(streamName, 'second');
      await waitForEndpoint('accepted second');
      const { destination: changed } = await readStream(streamName);
      expect(changed).toEqual({ ...destination, attributes: [] });
      await send('PUT', `/streams/${streamName}/destination`, {
        value: { ...changed, endpointName: 'Collector 2' },
        loaded: changed,
      });
      await put(streamName, 'third');
      await waitForEndpoint('refused third');

      const failed = await firstObject('http-errors/', { wait: BACKUP_WAIT });
      expect(failed.key).toContain('http-endpoint-failed/');
      expect(failed.text).toContain(Buffer.from('third').toString('base64'));
      expect(failed.text).not.toContain(Buffer.from('second').toString('base64'));
    },
    TIMEOUT_MS,
  );

  it(
    'should change the settings of a stream one section after the other',
    async () => {
      const streamName = await createStream('edit', { tags: { team: 'web' } });
      const { destination, backup } = await readStream(streamName);
      const changed = {
        ...destination,
        bucket: otherBucket,
        prefix: 'moved/',
        compression: 'GZIP',
        fileExtension: '.txt.gz',
        timeZone: 'Asia/Tokyo',
      };
      await send('PUT', `/streams/${streamName}/destination`, {
        value: changed,
        loaded: destination,
      });
      const stale = await call('PUT', `/streams/${streamName}/destination`, {
        value: { ...destination, prefix: 'stale/' },
        loaded: destination,
      });
      expect(stale.status).toBe(409);
      expect(await stale.json()).toMatchObject({ error: { code: 'ChangedSinceOpened' } });

      const settings = backupTo('copies/');
      await send('PUT', `/streams/${streamName}/backup`, {
        value: { mode: 'Enabled', settings },
        loaded: backup,
      });
      await send('PUT', `/streams/${streamName}/error-logging`, { value: false, loaded: true });
      await send('PUT', `/streams/${streamName}/encryption`, {
        value: { isEnabled: true, keyArn: null },
        loaded: { isEnabled: false, keyArn: null },
      });
      await send('PUT', `/streams/${streamName}/tags`, {
        tags: { stage: 'test' },
        loaded: { team: 'web' },
      });

      const stream = await vi.waitFor(async () => {
        const current = await readStream(streamName);
        expect(current.encryption.status).toBe('ENABLED');
        return current;
      }, WAIT);
      expect(stream).toMatchObject({
        destination: changed,
        backup: { mode: 'Enabled', settings },
        errorLogging: { isEnabled: false },
        tags: { stage: 'test' },
      });
      // The role that Playground made may write to the new bucket too
      await put(streamName, 'after the edit');
      expect((await firstObject('moved/', { bucketName: otherBucket })).key).toMatch(/\.txt\.gz$/);
    },
    TIMEOUT_MS,
  );

  it(
    'should keep what another tool set while other settings change',
    async () => {
      const lambda = processor('Lambda', {
        LambdaArn: functionArn,
        NumberOfRetries: '1',
        RoleArn: roleArn,
        BufferSizeInMBs: '5',
        BufferIntervalInSeconds: '60',
      });
      const delimiters = [
        processor('RecordDeAggregation', { SubRecordType: 'DELIMITED', Delimiter: '|' }),
        processor('AppendDelimiterToRecord', { Delimiter: '|END|' }),
      ] as const;
      const queryOf = (query: string) =>
        processor('MetadataExtraction', {
          MetadataExtractionQuery: query,
          JsonParsingEngine: 'JQ-1.6',
        });
      const logging = { LogGroupName: '/own/group', LogStreamName: 'own-stream' };
      const streamName = await createStreamElsewhere('elsewhere', {
        Prefix: 'elsewhere/!{partitionKeyFromQuery:team}/',
        ErrorOutputPrefix: 'elsewhere-errors/!{firehose:error-output-type}/',
        BufferingHints: { SizeInMBs: 64, IntervalInSeconds: 60 },
        DynamicPartitioningConfiguration: { Enabled: true },
        CloudWatchLoggingOptions: { Enabled: true, ...logging },
        ProcessingConfiguration: {
          Enabled: true,
          Processors: [delimiters[0], lambda, queryOf('{team:.team}'), delimiters[1]],
        },
      });

      const { destination, transformation } = await readStream(streamName);
      await send('PUT', `/streams/${streamName}/destination`, {
        value: { ...destination, bufferSizeMb: 100, partitionQuery: '{team:.group}' },
        loaded: destination,
      });
      await send('PUT', `/streams/${streamName}/transformation`, {
        value: { ...transformation, decompressesLogs: true },
        loaded: transformation,
      });
      await send('PUT', `/streams/${streamName}/error-logging`, { value: false, loaded: true });
      await send('PUT', `/streams/${streamName}/error-logging`, { value: true, loaded: false });

      const stored = await describeDestination(streamName);
      expect(stored?.ProcessingConfiguration?.Processors).toEqual([
        processor('Decompression', { CompressionFormat: 'GZIP' }),
        delimiters[0],
        lambda,
        queryOf('{team:.group}'),
        delimiters[1],
      ]);
      expect(stored?.CloudWatchLoggingOptions).toEqual({ Enabled: true, ...logging });
      expect(stored?.BufferingHints?.SizeInMBs).toBe(100);
    },
    TIMEOUT_MS,
  );

  it(
    'should deliver only the messages of log events once that is turned on',
    async () => {
      const streamName = await createStream('logs');
      const { transformation, arn } = await readStream(streamName);
      await send('PUT', `/streams/${streamName}/transformation`, {
  it(
    'should take every record again once the decompression is off',
    async () => {
      const streamName = await createStreamElsewhere('plain', {
        Prefix: 'plain/',
        BufferingHints: { SizeInMBs: 1, IntervalInSeconds: 0 },
        ProcessingConfiguration: {
          Enabled: true,
          Processors: [
            processor('Decompression', { CompressionFormat: 'GZIP' }),
            processor('CloudWatchLogProcessing', { DataMessageExtraction: 'false' }),
          ],
        },
      });
      const { transformation } = await readStream(streamName);
      await send('PUT', `/streams/${streamName}/transformation`, {
        value: { ...transformation, decompressesLogs: false },
        loaded: transformation,
      });
      await put(streamName, 'no log event');

      expect((await firstObject('plain/')).text).toBe('no log event');
    },
    TIMEOUT_MS,
  );

        value: { ...transformation, decompressesLogs: true, extractsMessages: true },
        loaded: transformation,
      });
      const logGroupName = `/${name}/source`;
      const policy = { RoleName: `${name}-logs`, PolicyName: 'firehose' };
      const logsRoleArn = await createRole(policy, 'logs.amazonaws.com', 'firehose:*');
      await getLogs().send(new CreateLogGroupCommand({ logGroupName }));
      try {
        await getLogs().send(new CreateLogStreamCommand({ logGroupName, logStreamName: 'app' }));
        await getLogs().send(
          new PutSubscriptionFilterCommand({
            logGroupName,
            filterName: 'to-firehose',
            filterPattern: '',
            destinationArn: arn,
            roleArn: logsRoleArn,
          }),
        );
        await getLogs().send(
          new PutLogEventsCommand({
            logGroupName,
            logStreamName: 'app',
            logEvents: [{ timestamp: Date.now(), message: 'order received' }],
          }),
        );

        expect((await firstObject('logs/')).text.trim()).toBe('order received');
      } finally {
        await getLogs().send(new DeleteLogGroupCommand({ logGroupName }));
        await deleteRole(policy);
      }
    },
    TIMEOUT_MS,
  );

  it(
    'should change the role for the delivery, the backup and the function',
    async () => {
      const secondRole = `${name}-role2`;
      const streamName = await createStream('role', {
        transformation: {
          lambda: { functionArn, bufferSizeMb: 1, bufferIntervalSeconds: 0 },
          decompressesLogs: false,
          extractsMessages: false,
        },
        backup: {
          mode: 'Enabled',
          settings: backupTo('role-source/'),
        },
      });
      const [policyName = ''] = await listPoliciesOf(streamName, roleName);
      expect(policyName).not.toBe('');
      const { role } = await send<{ role: { arn: string } }>('POST', '/service-roles', {
        roleName: secondRole,
      });
      try {
        await send('PUT', `/streams/${streamName}/service-role`, {
          value: role.arn,
          loaded: roleArn,
        });
        await put(streamName, 'by the second role');

        expect(await readStream(streamName)).toMatchObject({
          roleArn: role.arn,
          backupRoleArn: role.arn,
          functionRoleArn: role.arn,
        });
        expect((await firstObject('role/')).text).toBe('BY THE SECOND ROLE');
        const copy = await firstObject('role-source/', { wait: BACKUP_WAIT });
        expect(copy.text.trim()).toBe('by the second role');
        // The permission for this stream went along with it
        expect(await listPolicies(roleName)).not.toContain(policyName);
        expect(await listPolicies(secondRole)).toEqual([policyName]);

        await send('DELETE', `/streams/${streamName}`);
        expect(await listPolicies(secondRole)).toEqual([]);
      } finally {
        await call('DELETE', `/service-roles/${secondRole}`);
      }
    },
    TIMEOUT_MS,
  );

  it(
    'should keep the permissions of a stream whose name differs only in case',
    async () => {
      const first = await createStream('Case');
      const second = await createStream('case', {
        destination: { ...s3Destination('case/'), bucket: otherBucket },
      });
      await send('DELETE', `/streams/${second}`);
      await put(first, 'still allowed');

      expect((await firstObject('Case/')).text).toBe('still allowed');
    },
    TIMEOUT_MS,
  );

  it('should not touch the permissions of a role that Playground did not make', async () => {
    const policy = { RoleName: `${name}-own`, PolicyName: 'own' };
    const ownRoleArn = await createRole(policy, 'firehose.amazonaws.com', 's3:*');
    try {
      const streamName = await createStream('own', { roleArn: ownRoleArn });
      await put(streamName, 'own role');

      expect((await firstObject('own/')).text).toBe('own role');
      expect(await listPolicies(policy.RoleName)).toEqual(['own']);
    } finally {
      await deleteRole(policy);
    }
  });

  it(
    'should graph what arrived and what was delivered',
    async () => {
      const streamName = await createStream('graphs');
      await put(streamName, 'counted');
      await firstObject('graphs/');

      await vi.waitFor(async () => {
        const now = Date.now();
        const query = `startTime=${now - HOUR_MS}&endTime=${now}&period=60`;
        const { metrics } = await send<{ metrics: Array<{ id: string; points: unknown[] }> }>(
          'GET',
          `/streams/${streamName}/metrics?${query}`,
        );
        const empty = metrics.filter(({ points }) => points.length === 0).map(({ id }) => id);
        expect(empty).toEqual([]);
      }, WAIT);
    },
    TIMEOUT_MS,
  );
});
