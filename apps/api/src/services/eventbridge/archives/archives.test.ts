import {
  CreateArchiveCommand,
  DescribeArchiveCommand,
  EventBridgeClient,
  ListArchivesCommand,
  StartReplayCommand,
  UpdateArchiveCommand,
} from '@aws-sdk/client-eventbridge';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNT_ID, createTestContext, REGION } from '../eventbridge-test-context.js';
import { createArchive, listArchives, updateArchive } from './archive-service.js';
import { startReplay } from './replay-service.js';

const eventBridgeMock = mockClient(EventBridgeClient);
const context = createTestContext();
const BUS_ARN = `arn:aws:events:${REGION}:${ACCOUNT_ID}:event-bus/orders`;
const ARCHIVE_ARN = `arn:aws:events:${REGION}:${ACCOUNT_ID}:archive/orders-archive`;

describe('archives and replays', () => {
  beforeEach(() => {
    eventBridgeMock.reset();
  });

  it('should follow every page of archives and read the bus name and the retention', async () => {
    // Arrange
    eventBridgeMock
      .on(ListArchivesCommand)
      .resolvesOnce({
        Archives: [{ ArchiveName: 'forever', EventSourceArn: BUS_ARN, RetentionDays: 0 }],
        NextToken: 'next',
      })
      .resolves({ Archives: [{ ArchiveName: 'week', RetentionDays: 7, EventCount: 3 }] });

    // Act
    const archives = await listArchives(context);

    // Assert
    expect(archives).toMatchObject([
      { name: 'forever', eventBusName: 'orders', retentionDays: null, eventCount: 0 },
      { name: 'week', retentionDays: 7, eventCount: 3 },
    ]);
  });

  it('should archive the events of the named bus', async () => {
    eventBridgeMock.on(CreateArchiveCommand).resolves({ ArchiveArn: ARCHIVE_ARN });

    await createArchive(context, { name: 'orders-archive', eventBusName: 'orders' });

    expect(eventBridgeMock.commandCalls(CreateArchiveCommand)[0]?.args[0].input).toMatchObject({
      ArchiveName: 'orders-archive',
      EventSourceArn: BUS_ARN,
    });
  });

  it('should send empty values for the settings an update clears', async () => {
    eventBridgeMock.on(UpdateArchiveCommand).resolves({ ArchiveArn: ARCHIVE_ARN });

    await updateArchive(context, 'orders-archive', { retentionDays: 5 });

    expect(eventBridgeMock.commandCalls(UpdateArchiveCommand)[0]?.args[0].input).toEqual({
      ArchiveName: 'orders-archive',
      Description: '',
      EventPattern: '',
      RetentionDays: 5,
      KmsKeyIdentifier: '',
    });
  });

  it('should send only the settings that changed since the form was opened', async () => {
    eventBridgeMock
      .on(DescribeArchiveCommand)
      .resolves({ ArchiveArn: ARCHIVE_ARN, EventPattern: '{ "source": [ "a" ] }' });
    eventBridgeMock.on(UpdateArchiveCommand).resolves({ ArchiveArn: ARCHIVE_ARN });
    const loaded = { description: 'Orders', eventPattern: '{"source":["a"]}', retentionDays: 5 };

    await updateArchive(
      context,
      'orders-archive',
      { description: 'All orders', retentionDays: 5 },
      loaded,
    );

    const input = eventBridgeMock.commandCalls(UpdateArchiveCommand)[0]?.args[0].input;
    expect(input).toEqual({
      ArchiveName: 'orders-archive',
      Description: 'All orders',
      EventPattern: '',
    });
    expect(input?.RetentionDays).toBeUndefined();
  });

  it('should refuse to replace an event pattern that was changed elsewhere', async () => {
    eventBridgeMock
      .on(DescribeArchiveCommand)
      .resolves({ ArchiveArn: ARCHIVE_ARN, EventPattern: '{"source":["elsewhere"]}' });
    const loaded = { eventPattern: '{"source":["a"]}', retentionDays: 5 };

    const update = updateArchive(
      context,
      'orders-archive',
      { ...loaded, eventPattern: '{"source":["mine"]}' },
      loaded,
    );

    await expect(update).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(eventBridgeMock.commandCalls(UpdateArchiveCommand)).toHaveLength(0);
  });

  it('should replay to the bus the archive belongs to', async () => {
    // Arrange
    eventBridgeMock
      .on(DescribeArchiveCommand)
      .resolves({ ArchiveArn: ARCHIVE_ARN, EventSourceArn: BUS_ARN });
    eventBridgeMock.on(StartReplayCommand).resolves({ ReplayArn: 'arn:replay' });

    // Act
    await startReplay(context, {
      name: 'again',
      archiveName: 'orders-archive',
      eventsFrom: '2026-12-01T00:00:00Z',
      eventsUntil: '2026-12-02T00:00:00Z',
      ruleArns: ['arn:rule'],
    });

    // Assert
    expect(eventBridgeMock.commandCalls(StartReplayCommand)[0]?.args[0].input).toMatchObject({
      ReplayName: 'again',
      EventSourceArn: ARCHIVE_ARN,
      EventStartTime: new Date('2026-12-01T00:00:00Z'),
      Destination: { Arn: BUS_ARN, FilterArns: ['arn:rule'] },
    });
  });
});
