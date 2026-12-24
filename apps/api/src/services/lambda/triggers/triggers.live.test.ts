import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
  PutItemCommand,
} from '@aws-sdk/client-dynamodb';
import { CreateKeyCommand, KMSClient, ScheduleKeyDeletionCommand } from '@aws-sdk/client-kms';
import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import { TEST_ACCOUNT_ID, TEST_REGION } from '../lambda-test-context.js';
import type { EventSourceMapping } from './event-source-mappings-service.js';

const MIN_KEY_DELETION_DAYS = 7;

describeLive('Lambda event source mappings against the live emulator', () => {
  const live = createLambdaLiveContext();

  afterAll(() => live.cleanUp(), LIVE_TEST_TIMEOUT_MS);

  async function getMapping(uuid: string): Promise<EventSourceMapping> {
    const path = `/lambda/event-source-mappings/${uuid}`;
    return (await live.expectOk<{ eventSourceMapping: EventSourceMapping }>(path))
      .eventSourceMapping;
  }

  /** Lambda refuses to change or delete a mapping while a change is in progress. */
  function waitForState(uuid: string, state: string): Promise<EventSourceMapping> {
    return live.waitFor(`the mapping to be ${state}`, async () => {
      const mapping = await getMapping(uuid);
      return mapping.state === state ? mapping : undefined;
    });
  }

  it(
    'should read a table stream, change every setting and turn them off again',
    async () => {
      // Arrange
      const dynamoDb = live.client('dynamodb', (config) => new DynamoDBClient(config));
      const tableName = live.uniqueName();
      const functionName = await live.createFunction();
      const { TableDescription: table } = await dynamoDb.send(
        new CreateTableCommand({
          TableName: tableName,
          AttributeDefinitions: [{ AttributeName: 'id', AttributeType: 'S' }],
          KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }],
          BillingMode: 'PAY_PER_REQUEST',
          StreamSpecification: { StreamEnabled: true, StreamViewType: 'NEW_IMAGE' },
        }),
      );
      live.onCleanUp(() => dynamoDb.send(new DeleteTableCommand({ TableName: tableName })));
      const { options } = await live.expectOk<{ options: { arn: string; name: string }[] }>(
        '/lambda/resource-options/table-streams',
      );
      expect(options).toContainEqual({ arn: table?.LatestStreamArn, name: tableName });

      // Act
      const { eventSourceMapping: created } = await live.expectOk<{
        eventSourceMapping: EventSourceMapping;
      }>(`/lambda/functions/${functionName}/event-source-mappings`, 'POST', {
        eventSourceArn: table?.LatestStreamArn,
        enabled: true,
        startingPosition: 'TRIM_HORIZON',
        batchSize: 5,
        maximumRetryAttempts: 2,
        maximumRecordAgeInSeconds: 120,
        bisectBatchOnFunctionError: true,
        parallelizationFactor: 2,
        metricsEnabled: true,
        filterPatterns: ['{"eventName":["INSERT"]}'],
        tags: { team: 'orders' },
      });
      live.onCleanUp(async () => {
        await waitForState(created.uuid, 'Enabled').catch(() => undefined);
        await live.send(`/lambda/event-source-mappings/${created.uuid}`, 'DELETE');
      });
      await waitForState(created.uuid, 'Enabled');
      await dynamoDb.send(new PutItemCommand({ TableName: tableName, Item: { id: { S: '1' } } }));

      // Assert
      const processed = await live.waitFor('the stream record', async () => {
        const mapping = await getMapping(created.uuid);
        return mapping.lastProcessingResult === 'OK' ? mapping : undefined;
      });
      expect(processed).toMatchObject({
        startingPosition: 'TRIM_HORIZON',
        maximumRetryAttempts: 2,
        bisectBatchOnFunctionError: true,
        parallelizationFactor: 2,
        metricsEnabled: true,
        filterPatterns: ['{"eventName":["INSERT"]}'],
      });

      await live.expectOk(`/lambda/event-source-mappings/${created.uuid}`, 'PATCH', {
        maximumRetryAttempts: -1,
        maximumRecordAgeInSeconds: -1,
        bisectBatchOnFunctionError: false,
        metricsEnabled: false,
        filterPatterns: [],
        onFailureDestinationArn: null,
      });
      const changed = await waitForState(created.uuid, 'Enabled');
      expect(changed).toMatchObject({
        maximumRetryAttempts: -1,
        bisectBatchOnFunctionError: false,
        metricsEnabled: false,
        filterPatterns: [],
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should encrypt the filters of a queue trigger and turn provisioned mode on and off',
    async () => {
      // Arrange
      const kms = live.client('kms', (config) => new KMSClient(config));
      const queueName = live.uniqueName();
      const functionName = await live.createFunction();
      await live.expectOk('/sqs/queues', 'POST', { name: queueName, type: 'standard' });
      live.onCleanUp(() => live.send(`/sqs/queues/${queueName}`, 'DELETE'));
      const { KeyMetadata: key } = await kms.send(
        new CreateKeyCommand({
          Policy: JSON.stringify({
            Version: '2012-10-17',
            Statement: [
              {
                Effect: 'Allow',
                Principal: { AWS: `arn:aws:iam::${TEST_ACCOUNT_ID}:root` },
                Action: 'kms:*',
                Resource: '*',
              },
              {
                Effect: 'Allow',
                Principal: { Service: 'lambda.amazonaws.com' },
                Action: 'kms:Decrypt',
                Resource: '*',
              },
            ],
          }),
        }),
      );
      live.onCleanUp(() =>
        kms.send(
          new ScheduleKeyDeletionCommand({
            KeyId: key?.KeyId,
            PendingWindowInDays: MIN_KEY_DELETION_DAYS,
          }),
        ),
      );
      const filterPatterns = ['{"body":{"type":["order"]}}'];

      // Act
      const { eventSourceMapping: created } = await live.expectOk<{
        eventSourceMapping: EventSourceMapping;
      }>(`/lambda/functions/${functionName}/event-source-mappings`, 'POST', {
        eventSourceArn: `arn:aws:sqs:${TEST_REGION}:${TEST_ACCOUNT_ID}:${queueName}`,
        enabled: false,
        filterPatterns,
        kmsKeyArn: key?.Arn,
        provisionedPollers: { minimum: 2, maximum: 10 },
      });
      live.onCleanUp(() => live.send(`/lambda/event-source-mappings/${created.uuid}`, 'DELETE'));

      // Assert
      expect(await waitForState(created.uuid, 'Disabled')).toMatchObject({
        filterPatterns,
        kmsKeyArn: key?.Arn,
        provisionedPollers: { minimum: 2, maximum: 10 },
      });
      const mappingPath = `/lambda/event-source-mappings/${created.uuid}`;
      const refused = await live.send(mappingPath, 'PATCH', {
        provisionedPollers: null,
        loaded: { provisionedPollers: { minimum: 1, maximum: 10 } },
      });
      expect(refused.status).toBe(409);
      await live.expectOk(mappingPath, 'PATCH', {
        kmsKeyArn: null,
        provisionedPollers: null,
        loaded: { provisionedPollers: { minimum: 2, maximum: 10 } },
      });
      expect(await waitForState(created.uuid, 'Disabled')).toMatchObject({
        filterPatterns,
        kmsKeyArn: null,
        provisionedPollers: null,
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
