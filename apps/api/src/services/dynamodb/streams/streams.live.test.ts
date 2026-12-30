import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { createTable, dropTables, sendDynamodb, waitFor } from '../dynamodb-live-helpers.js';
import type { KinesisDestination } from './streams-service.js';

describeLive('DynamoDB Kinesis destinations against the live emulator', () => {
  const tableName = uniqueName('lc-ddb-kds');
  let streamArn = '';

  beforeAll(async () => {
    const table = await createTable({ name: tableName, partitionKey: { name: 'pk', type: 'S' } });
    const [, partition, , region, accountId] = table.arn.split(':');
    // The destination names a stream that doesn't exist, which DynamoDB notices only afterwards
    streamArn = `arn:${partition}:kinesis:${region}:${accountId}:stream/${tableName}-missing`;
  });

  afterAll(() => dropTables([tableName]));

  it('should report a destination whose stream does not exist as failed, with the reason', async () => {
    // Act
    const enabled = await sendDynamodb(`/tables/${tableName}/kinesis-destinations`, 'POST', {
      streamArn,
    });
    const destination = await waitFor(
      async () =>
        (
          await sendDynamodb<{ destinations: KinesisDestination[] }>(
            `/tables/${tableName}/kinesis-destinations`,
          )
        ).body.destinations.find((candidate) => candidate.streamArn === streamArn),
      (candidate) => candidate !== undefined && candidate.status !== 'ENABLING',
    );

    // Assert
    expect(enabled.status).toBe(204);
    expect(destination?.status).toBe('ENABLE_FAILED');
    expect(destination?.statusDescription).toContain('no Kinesis data stream');
  });

  it('should refuse a stream ARN that is not a Kinesis stream ARN', async () => {
    // Act
    const response = await sendDynamodb<{ error: { code: string } }>(
      `/tables/${tableName}/kinesis-destinations`,
      'POST',
      { streamArn: 'my-stream' },
    );

    // Assert
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});
