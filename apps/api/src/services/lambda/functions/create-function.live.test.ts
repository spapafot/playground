import { CreateKeyCommand, KMSClient, ScheduleKeyDeletionCommand } from '@aws-sdk/client-kms';
import { GetFunctionCommand, InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { FunctionDetail, FunctionSummary } from './function-mappers.js';

const live = createLambdaLiveContext();
const lambda = live.client('create-lambda', (config) => new LambdaClient(config));
const kms = live.client('create-kms', (config) => new KMSClient(config));
const MIN_KEY_DELETION_DAYS = 7;
const PYTHON = 'python3.13';

/** One event per blueprint that needs no other resource, with what the sample answers. */
const BLUEPRINT_EVENTS: [string, unknown, string][] = [
  ['hello-world', { key1: 'hi' }, 'hi'],
  ['process-sqs-messages', { Records: [{ messageId: '1', body: 'a' }] }, 'Processed 1 messages.'],
  ['process-sns-message', { Records: [{ Sns: { Message: 'news' } }] }, 'news'],
  [
    'process-dynamodb-updates',
    { Records: [{ eventName: 'INSERT', dynamodb: { Keys: { id: { S: '1' } } } }] },
    'Processed 1 records.',
  ],
  [
    'process-kinesis-records',
    { Records: [{ kinesis: { data: Buffer.from('tick').toString('base64') } }] },
    'Processed 1 records.',
  ],
];

afterAll(live.cleanUp, LIVE_TEST_TIMEOUT_MS);

async function invoke(functionName: string, event: unknown, tenantId?: string) {
  const { Payload: payload, FunctionError: error } = await lambda.send(
    new InvokeCommand({
      FunctionName: functionName,
      Payload: JSON.stringify(event),
      TenantId: tenantId,
    }),
  );
  return { error, result: JSON.parse(payload?.transformToString() || 'null') as unknown };
}

async function getDetail(functionName: string): Promise<FunctionDetail> {
  const body = await live.expectOk<{ function: FunctionDetail }>(
    `/lambda/functions/${functionName}`,
  );
  return body.function;
}

describeLive('Lambda create function settings against the emulator', () => {
  it(
    'should create a function with a URL, tags and an encrypted package that stays encrypted',
    async () => {
      // Arrange
      const { KeyMetadata: key } = await kms.send(new CreateKeyCommand({}));
      live.onCleanUp(() =>
        kms.send(
          new ScheduleKeyDeletionCommand({
            KeyId: key?.KeyId,
            PendingWindowInDays: MIN_KEY_DELETION_DAYS,
          }),
        ),
      );

      // Act: the code change deploys a new package
      const functionName = await live.createFunction({
        code: "export const handler = async () => 'changed';\n",
        settings: {
          tags: { team: 'web' },
          functionUrl: { authType: 'NONE', invokeMode: 'BUFFERED' },
          sourceKmsKeyArn: key?.Arn,
        },
      });
      const detail = await getDetail(functionName);
      const stored = await lambda.send(new GetFunctionCommand({ FunctionName: functionName }));
      const { result } = await invoke(functionName, {});
      const fromUrl = await live.callUrl(detail.functionUrl ?? '');

      // Assert
      expect(detail.functionUrl).toMatch(/^https?:/);
      // The public URL runs the function only with both statements the console adds
      expect(fromUrl).toMatchObject({ status: 200, body: 'changed' });
      expect(stored.Tags).toMatchObject({ team: 'web' });
      expect(stored.Code?.SourceKMSKeyArn).toBe(key?.Arn);
      expect(result).toBe('changed');
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should create a durable function whose starter code runs',
    async () => {
      // Act
      const functionName = await live.createFunction({
        runtime: PYTHON,
        settings: { durable: { executionTimeout: 900, retentionPeriodInDays: 1 } },
      });
      const detail = await getDetail(functionName);
      const { error, result } = await invoke(functionName, { name: 'Ada' });

      // Assert
      expect(detail.durable).toEqual({ executionTimeout: 900, retentionPeriodInDays: 1 });
      expect(error).toBeUndefined();
      expect(JSON.stringify(result)).toContain('Hello from Durable Lambda, Ada!');
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should leave the function list as soon as a durable function is deleted',
    async () => {
      // Arrange
      const functionName = await live.createFunction({
        runtime: PYTHON,
        settings: { durable: { executionTimeout: 900, retentionPeriodInDays: 1 } },
      });

      // Act
      await live.expectOk(`/lambda/functions/${functionName}`, 'DELETE');
      const { functions } = await live.expectOk<{ functions: FunctionSummary[] }>(
        '/lambda/functions',
      );

      // Assert
      expect(functions.map((item) => item.functionName)).not.toContain(functionName);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should run a function with tenant isolation only for a tenant',
    async () => {
      // Arrange
      const functionName = await live.createFunction({ settings: { isTenantIsolated: true } });

      // Act
      const withTenant = await invoke(functionName, {}, 'tenant-a');

      // Assert
      expect(withTenant.error).toBeUndefined();
      await expect(invoke(functionName, {})).rejects.toThrow();
      expect((await getDetail(functionName)).tenantIsolationMode).toBe('PER_TENANT');
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it.each(BLUEPRINT_EVENTS)(
    'should run the blueprint %s in Node.js and Python',
    async (blueprintId, event, expected) => {
      for (const runtime of ['nodejs22.x', PYTHON]) {
        // Act
        const functionName = await live.createFunction({ runtime, settings: { blueprintId } });
        const { error, result } = await invoke(functionName, event);

        // Assert
        expect({ runtime, error, result }).toEqual({ runtime, error: undefined, result: expected });
      }
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it.each(['nodejs22.x', PYTHON])(
    'should read an object and a table with the AWS SDK of %s',
    async (runtime) => {
      // Arrange
      const reader = await live.createFunction({
        runtime,
        settings: { blueprintId: 'get-s3-object' },
      });
      const service = await live.createFunction({
        runtime,
        settings: { blueprintId: 'http-microservice' },
      });
      const missingObject = {
        Records: [{ s3: { bucket: { name: 'lc-lam-none' }, object: { key: 'a+b.txt' } } }],
      };

      // Act
      const read = await invoke(reader, missingObject);
      const withoutTable = await invoke(service, { httpMethod: 'GET' });

      // Assert: the SDK loads and answers for the missing bucket
      expect(read.error).toBe('Unhandled');
      expect(JSON.stringify(read.result)).toMatch(/404|NotFound|Not Found/);
      expect(withoutTable.result).toMatchObject({ statusCode: 400 });
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
