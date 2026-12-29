import {
  CreateTableCommand,
  DeleteTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
  PutItemCommand,
} from '@aws-sdk/client-dynamodb';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../../test/live-lambda.js';
import { createEventBridgeLiveHelpers } from '../eventbridge-live-helpers.js';
import type { PipeDetail, PipeSummary } from './pipe-service.js';

const DELIVERY_TIMEOUT_MS = 40_000;
const POLL_INTERVAL_MS = 250;
const POLL_ATTEMPTS = 60;
const PIPES_PATH = '/api/eventbridge/pipes';

describeLive('EventBridge Pipes against the live emulator', () => {
  const app = liveApp();
  const live = createEventBridgeLiveHelpers(app);
  const lambda = createLiveLambdaHelpers(app);
  const config = loadConfig();
  const dynamodb = new ClientFactory(config, new EmulatorConnection(config)).provider(
    'pipes-live-dynamodb',
    (base) => new DynamoDBClient(base),
  );
  const prefix = uniqueName('lc-evt-pipe');
  const sourceName = `${prefix}-in`;
  const targetName = `${prefix}-out`;
  const logGroupName = `/aws/vendedlogs/pipes/${prefix}`;
  const pipePath = `${PIPES_PATH}/${prefix}`;
  let sourceArn = '';
  let targetArn = '';
  let functionArn = '';
  let streamArn = '';
  let roleArn = '';

  const streamSource = (splitsFailedBatches: boolean) => ({
    batchSize: 1,
    batchingWindowInSeconds: 0,
    stream: {
      startingPosition: 'TRIM_HORIZON',
      maximumRecordAgeInSeconds: -1,
      maximumRetryAttempts: -1,
      parallelizationFactor: 1,
      splitsFailedBatches,
    },
  });

  const settings = (changes: object = {}) => ({
    source: { batchSize: 1, batchingWindowInSeconds: 0 },
    target: { arn: targetArn },
    roleArn,
    ...changes,
  });

  async function waitForState(state: string, path = pipePath): Promise<PipeDetail> {
    for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
      const { pipe } = await live.sendJson<{ pipe: PipeDetail }>('GET', path);
      if (pipe.state === state) return pipe;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
    throw new Error(`The pipe did not reach ${state}.`);
  }

  /** The log record of an execution follows the delivery. */
  async function waitForLogEvent(text: string): Promise<boolean> {
    const path = `/api/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}/events`;
    for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
      const { events } = await live.sendJson<{ events: Array<{ message: string }> }>('GET', path);
      if (events.some(({ message }) => message.includes(text))) return true;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
    return false;
  }

  const sendMessage = (body: string) =>
    live.sendJson('POST', `/api/sqs/queues/${sourceName}/messages`, { body }, 201);

  beforeAll(async () => {
    sourceArn = await live.createQueue(sourceName);
    targetArn = await live.createQueue(targetName);
    functionArn = await lambda.createLoggingFunction(prefix);
    await dynamodb().send(
      new CreateTableCommand({
        TableName: prefix,
        KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }],
        AttributeDefinitions: [{ AttributeName: 'id', AttributeType: 'S' }],
        BillingMode: 'PAY_PER_REQUEST',
        StreamSpecification: { StreamEnabled: true, StreamViewType: 'NEW_IMAGE' },
      }),
    );
    const { Table: table } = await dynamodb().send(new DescribeTableCommand({ TableName: prefix }));
    streamArn = table?.LatestStreamArn ?? '';
    roleArn = await live.createRole(`${prefix}-pipe`, 'pipes', {
      sourceArns: [sourceArn, streamArn],
      targetArns: [targetArn, functionArn],
      logGroupArns: [
        `arn:aws:logs:us-east-1:${sourceArn.split(':')[4] ?? ''}:log-group:${logGroupName}`,
      ],
    });
  }, LAMBDA_LIVE_TEST_TIMEOUT_MS);

  afterAll(async () => {
    await live.send('DELETE', pipePath);
    await live.send('DELETE', `${pipePath}-stream`);
    await dynamodb().send(new DeleteTableCommand({ TableName: prefix }));
    await live.deleteQueue(sourceName);
    await live.deleteQueue(targetName);
    await lambda.deleteLoggingFunction(prefix);
    await live.deleteRole(`${prefix}-pipe`);
    await live.send('DELETE', `/api/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`);
  }, LAMBDA_LIVE_TEST_TIMEOUT_MS);

  it(
    'should move the messages that match the filter, in the shape of the input template',
    async () => {
      // Arrange
      await live.sendJson(
        'POST',
        PIPES_PATH,
        {
          name: prefix,
          sourceArn,
          ...settings({
            description: 'Moves paid orders',
            filters: ['{"body":{"paid":[true]}}'],
            target: { arn: targetArn, inputTemplate: '{"order":<$.body.id>}' },
            logging: { level: 'INFO', includesExecutionData: true, logGroupName },
          }),
          tags: { purpose: 'test' },
        },
        201,
      );
      const pipe = await waitForState('RUNNING');

      // Act
      await sendMessage('{"id":"1","paid":false}');
      await sendMessage('{"id":"2","paid":true}');
      const messages = await live.receiveMessages(targetName);

      // Assert
      expect(messages.map(({ body }) => body)).toEqual(['{"order":"2"}']);
      expect(pipe).toMatchObject({
        sourceKind: 'sqs',
        targetKind: 'sqs',
        filters: ['{"body":{"paid":[true]}}'],
        logging: { level: 'INFO', includesExecutionData: true, logGroupName },
        tags: { purpose: 'test' },
      });
      expect(await waitForLogEvent('ExecutionSucceeded')).toBe(true);
    },
    DELIVERY_TIMEOUT_MS,
  );

  it(
    'should clear the settings that an update leaves out and send through the enrichment',
    async () => {
      // Act
      await live.sendJson('PUT', pipePath, settings({ enrichment: { arn: functionArn } }));
      const pipe = await waitForState('RUNNING');
      await sendMessage('{"id":"3","paid":false}');
      const [message] = await live.receiveMessages(targetName);

      // Assert
      expect(pipe).toMatchObject({
        description: null,
        filters: [],
        enrichmentArn: functionArn,
        target: { inputTemplate: null },
        logging: null,
      });
      // What the function returns replaces the message
      expect(message?.body).toBe('{}');
    },
    DELIVERY_TIMEOUT_MS,
  );

  it('should stop, start, tag and list a pipe by its source', async () => {
    await live.sendJson('POST', `${pipePath}/stop`, undefined, 204);
    await waitForState('STOPPED');
    await live.sendJson('POST', `${pipePath}/start`, undefined, 204);
    await waitForState('RUNNING');
    await live.sendJson('PUT', `${pipePath}/tags`, { tags: { team: 'a' } }, 204);

    const { pipes } = await live.sendJson<{ pipes: PipeSummary[] }>(
      'GET',
      `${PIPES_PATH}?source=${encodeURIComponent(sourceArn)}`,
    );

    expect(pipes.map(({ name }) => name)).toEqual([prefix]);
    expect((await waitForState('RUNNING')).tags).toEqual({ team: 'a' });
  });

  it(
    'should read a table stream and invoke a function',
    async () => {
      // Arrange
      const { tableStreams } = await live.sendJson<{
        tableStreams: Array<{ tableName: string; streamArn: string }>;
      }>('GET', '/api/eventbridge/table-streams');
      expect(tableStreams).toContainEqual({ tableName: prefix, streamArn });
      await live.sendJson(
        'POST',
        PIPES_PATH,
        {
          name: `${prefix}-stream`,
          sourceArn: streamArn,
          ...settings({
            source: streamSource(true),
            target: { arn: functionArn, waitsForResponse: false },
          }),
        },
        201,
      );

      // Act
      await dynamodb().send(
        new PutItemCommand({ TableName: prefix, Item: { id: { S: 'from-the-stream' } } }),
      );

      // Assert
      expect(await lambda.waitForLogMessage(prefix, 'from-the-stream')).toBe(true);
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );

  it('should turn off the split of failed batches', async () => {
    // Arrange
    const path = `${pipePath}-stream`;
    const before = await waitForState('RUNNING', path);

    // Act
    await live.sendJson(
      'PUT',
      path,
      settings({
        source: streamSource(false),
        target: { arn: functionArn, waitsForResponse: false },
      }),
    );

    // Assert
    expect(before.source.stream?.splitsFailedBatches).toBe(true);
    const after = await waitForState('RUNNING', path);
    expect(after.source.stream?.splitsFailedBatches).toBe(false);
  });
});
