import {
  CloudWatchLogsClient,
  CreateLogGroupCommand,
  CreateLogStreamCommand,
  DeleteLogGroupCommand,
  DeleteLogStreamCommand,
  DeleteRetentionPolicyCommand,
  DescribeLogGroupsCommand,
  DescribeLogStreamsCommand,
  FilterLogEventsCommand,
  GetLogEventsCommand,
  ListTagsForResourceCommand,
  PutLogGroupDeletionProtectionCommand,
  PutRetentionPolicyCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createLogsService,
  taggableLogGroupArn,
  toFilteredLogEvent,
  toLogEvent,
  toLogGroupSummary,
  toLogStreamSummary,
} from './logs-service.js';

const GROUP_NAME = '/aws/lambda/orders';
const GROUP_ARN = `arn:aws:logs:us-east-1:000000000000:log-group:${GROUP_NAME}`;
const STREAM_NAME = '2026/11/14/[$LATEST]abc123';
const CREATION_MS = Date.UTC(2026, 10, 14, 10, 30, 0, 123);
const EVENT_MS = Date.UTC(2026, 10, 14, 10, 31, 5, 456);
const INGESTION_MS = EVENT_MS + 120;

const logsMock = mockClient(CloudWatchLogsClient);
const service = createLogsService(() => new CloudWatchLogsClient({ region: 'us-east-1' }));

function describedGroup(name: string, overrides: Record<string, unknown> = {}) {
  const logGroupArn = `arn:aws:logs:us-east-1:000000000000:log-group:${name}`;
  return {
    logGroupName: name,
    creationTime: CREATION_MS,
    metricFilterCount: 0,
    arn: `${logGroupArn}:*`,
    logGroupArn,
    storedBytes: 0,
    logGroupClass: 'STANDARD' as const,
    deletionProtectionEnabled: false,
    ...overrides,
  };
}

beforeEach(() => {
  logsMock.reset();
});

describe('toLogGroupSummary', () => {
  it('should map every field the console shows and keep the ARN ending in ":*"', () => {
    // Arrange
    const group = describedGroup(GROUP_NAME, {
      retentionInDays: 7,
      storedBytes: 325,
      metricFilterCount: 2,
      logGroupClass: 'INFREQUENT_ACCESS',
      kmsKeyId: 'arn:aws:kms:us-east-1:000000000000:key/abc',
      deletionProtectionEnabled: true,
    });

    // Act
    const summary = toLogGroupSummary(group);

    // Assert
    expect(summary).toEqual({
      name: GROUP_NAME,
      arn: `${GROUP_ARN}:*`,
      creationTime: '2026-11-14T10:30:00.123Z',
      retentionInDays: 7,
      storedBytes: 325,
      metricFilterCount: 2,
      logGroupClass: 'INFREQUENT_ACCESS',
      kmsKeyId: 'arn:aws:kms:us-east-1:000000000000:key/abc',
      deletionProtection: true,
    });
  });

  it('should default the missing fields when the emulator leaves them out', () => {
    // Arrange
    const group = { logGroupName: GROUP_NAME, logGroupArn: GROUP_ARN };

    // Act
    const summary = toLogGroupSummary(group);

    // Assert
    expect(summary).toEqual({
      name: GROUP_NAME,
      arn: `${GROUP_ARN}:*`,
      creationTime: null,
      retentionInDays: null,
      storedBytes: null,
      metricFilterCount: 0,
      logGroupClass: 'STANDARD',
      kmsKeyId: null,
      deletionProtection: false,
    });
  });
});

describe('taggableLogGroupArn', () => {
  it('should strip ":*" from the ARN when there is no logGroupArn', () => {
    expect(taggableLogGroupArn({ arn: `${GROUP_ARN}:*` })).toBe(GROUP_ARN);
  });
});

describe('stream and event mappers', () => {
  it('should map a log stream with ISO times and null for an empty stream', () => {
    // Arrange
    const stream = { logStreamName: STREAM_NAME, arn: 'stream-arn', creationTime: CREATION_MS };

    // Act
    const summary = toLogStreamSummary(stream);

    // Assert
    expect(summary).toEqual({
      name: STREAM_NAME,
      arn: 'stream-arn',
      creationTime: '2026-11-14T10:30:00.123Z',
      firstEventTime: null,
      lastEventTime: null,
      lastIngestionTime: null,
    });
  });

  it('should keep milliseconds in event timestamps', () => {
    // Arrange
    const event = { timestamp: EVENT_MS, ingestionTime: INGESTION_MS, message: 'START' };

    // Act
    const mapped = toLogEvent(event);

    // Assert
    expect(mapped).toEqual({
      timestamp: '2026-11-14T10:31:05.456Z',
      ingestionTime: '2026-11-14T10:31:05.576Z',
      message: 'START',
    });
  });

  it('should add the event id and stream name to a filtered event', () => {
    // Arrange
    const event = { eventId: 'e-1', logStreamName: STREAM_NAME, timestamp: EVENT_MS, message: 'x' };

    // Act
    const mapped = toFilteredLogEvent(event);

    // Assert
    expect(mapped).toMatchObject({ id: 'e-1', logStreamName: STREAM_NAME, message: 'x' });
  });
});

describe('createLogsService', () => {
  describe('listLogGroups', () => {
    it('should follow every DescribeLogGroups page when there are more than 50 groups', async () => {
      // Arrange
      logsMock
        .on(DescribeLogGroupsCommand)
        .resolvesOnce({ logGroups: [describedGroup('/a')], nextToken: 'page-2' })
        .resolvesOnce({ logGroups: [describedGroup('/b')] });

      // Act
      const groups = await service.listLogGroups();

      // Assert
      expect(groups.map((group) => group.name)).toEqual(['/a', '/b']);
      const calls = logsMock.commandCalls(DescribeLogGroupsCommand);
      expect(calls).toHaveLength(2);
      expect(calls[0]?.args[0].input).toMatchObject({ limit: 50 });
      expect(calls[1]?.args[0].input).toMatchObject({ nextToken: 'page-2' });
    });

    it('should count the log groups for the dashboard', async () => {
      // Arrange
      logsMock
        .on(DescribeLogGroupsCommand)
        .resolves({ logGroups: [describedGroup('/a'), describedGroup('/b')] });

      // Act
      const count = await service.countLogGroups();

      // Assert
      expect(count).toBe(2);
    });
  });

  describe('getLogGroup', () => {
    it('should pick the exact name when a longer sibling shares the prefix', async () => {
      // Arrange
      logsMock.on(DescribeLogGroupsCommand, { logGroupNamePrefix: GROUP_NAME }).resolves({
        logGroups: [
          describedGroup(`${GROUP_NAME}-v2`),
          describedGroup(GROUP_NAME, { retentionInDays: 14 }),
        ],
      });
      logsMock
        .on(ListTagsForResourceCommand, { resourceArn: GROUP_ARN })
        .resolves({ tags: { team: 'orders' } });

      // Act
      const group = await service.getLogGroup(GROUP_NAME);

      // Assert
      expect(group.name).toBe(GROUP_NAME);
      expect(group.retentionInDays).toBe(14);
      expect(group.tags).toEqual({ team: 'orders' });
    });

    it('should search the following pages when the first page has only siblings', async () => {
      // Arrange
      logsMock
        .on(DescribeLogGroupsCommand)
        .resolvesOnce({ logGroups: [describedGroup(`${GROUP_NAME}-a`)], nextToken: 'next' })
        .resolvesOnce({ logGroups: [describedGroup(GROUP_NAME)] });
      logsMock.on(ListTagsForResourceCommand).resolves({ tags: {} });

      // Act
      const group = await service.getLogGroup(GROUP_NAME);

      // Assert
      expect(group.name).toBe(GROUP_NAME);
    });

    it('should throw a 404 not-found error when no group has exactly that name', async () => {
      // Arrange
      logsMock
        .on(DescribeLogGroupsCommand)
        .resolves({ logGroups: [describedGroup(`${GROUP_NAME}-v2`)] });

      // Act
      const result = service.getLogGroup(GROUP_NAME);

      // Assert
      await expect(result).rejects.toMatchObject({
        name: 'ResourceNotFoundException',
        $metadata: { httpStatusCode: 404 },
      });
    });
  });

  describe('createLogGroup', () => {
    it('should pass class, KMS key, tags and deletion protection, then set the retention', async () => {
      // Arrange
      logsMock.on(CreateLogGroupCommand).resolves({});
      logsMock.on(PutRetentionPolicyCommand).resolves({});

      // Act
      await service.createLogGroup({
        name: GROUP_NAME,
        retentionInDays: 30,
        logGroupClass: 'INFREQUENT_ACCESS',
        kmsKeyId: 'key-arn',
        deletionProtection: true,
        tags: { team: 'orders' },
      });

      // Assert
      expect(logsMock.commandCalls(CreateLogGroupCommand)[0]?.args[0].input).toEqual({
        logGroupName: GROUP_NAME,
        logGroupClass: 'INFREQUENT_ACCESS',
        kmsKeyId: 'key-arn',
        deletionProtectionEnabled: true,
        tags: { team: 'orders' },
      });
      expect(logsMock.commandCalls(PutRetentionPolicyCommand)[0]?.args[0].input).toEqual({
        logGroupName: GROUP_NAME,
        retentionInDays: 30,
      });
    });

    it('should leave out empty tags and skip the retention call when it never expires', async () => {
      // Arrange
      logsMock.on(CreateLogGroupCommand).resolves({});

      // Act
      await service.createLogGroup({ name: GROUP_NAME, retentionInDays: null, tags: {} });

      // Assert
      const input = logsMock.commandCalls(CreateLogGroupCommand)[0]?.args[0].input;
      expect(input?.tags).toBeUndefined();
      expect(logsMock.commandCalls(PutRetentionPolicyCommand)).toHaveLength(0);
    });
  });

  describe('setRetention', () => {
    it('should delete the retention policy when the group should never expire', async () => {
      // Arrange
      logsMock.on(DeleteRetentionPolicyCommand).resolves({});

      // Act
      await service.setRetention(GROUP_NAME, null);

      // Assert
      expect(logsMock.commandCalls(DeleteRetentionPolicyCommand)[0]?.args[0].input).toEqual({
        logGroupName: GROUP_NAME,
      });
      expect(logsMock.commandCalls(PutRetentionPolicyCommand)).toHaveLength(0);
    });

    it('should put the retention policy when a number of days is given', async () => {
      // Arrange
      logsMock.on(PutRetentionPolicyCommand).resolves({});

      // Act
      await service.setRetention(GROUP_NAME, 365);

      // Assert
      expect(logsMock.commandCalls(PutRetentionPolicyCommand)[0]?.args[0].input).toEqual({
        logGroupName: GROUP_NAME,
        retentionInDays: 365,
      });
    });
  });

  describe('setDeletionProtection and deletes', () => {
    it('should send the group name as the identifier when deletion protection changes', async () => {
      // Arrange
      logsMock.on(PutLogGroupDeletionProtectionCommand).resolves({});

      // Act
      await service.setDeletionProtection(GROUP_NAME, false);

      // Assert
      expect(logsMock.commandCalls(PutLogGroupDeletionProtectionCommand)[0]?.args[0].input).toEqual(
        { logGroupIdentifier: GROUP_NAME, deletionProtectionEnabled: false },
      );
    });

    it('should delete a group and a stream by name', async () => {
      // Arrange
      logsMock.on(DeleteLogGroupCommand).resolves({});
      logsMock.on(DeleteLogStreamCommand).resolves({});

      // Act
      await service.deleteLogStream(GROUP_NAME, STREAM_NAME);
      await service.deleteLogGroup(GROUP_NAME);

      // Assert
      expect(logsMock.commandCalls(DeleteLogStreamCommand)[0]?.args[0].input).toEqual({
        logGroupName: GROUP_NAME,
        logStreamName: STREAM_NAME,
      });
      expect(logsMock.commandCalls(DeleteLogGroupCommand)[0]?.args[0].input).toEqual({
        logGroupName: GROUP_NAME,
      });
    });
  });

  describe('setTags', () => {
    it('should untag removed keys and tag changed ones on the ARN without ":*"', async () => {
      // Arrange
      logsMock.on(DescribeLogGroupsCommand).resolves({ logGroups: [describedGroup(GROUP_NAME)] });
      logsMock.on(ListTagsForResourceCommand).resolves({ tags: { team: 'a', env: 'dev' } });
      logsMock.on(UntagResourceCommand).resolves({});
      logsMock.on(TagResourceCommand).resolves({});

      // Act
      await service.setTags(GROUP_NAME, { tags: { env: 'prod' } });

      // Assert
      expect(logsMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: GROUP_ARN,
        tagKeys: ['team'],
      });
      expect(logsMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: GROUP_ARN,
        tags: { env: 'prod' },
      });
    });

    it('should keep a tag that was added since the page loaded', async () => {
      // Arrange
      logsMock.on(DescribeLogGroupsCommand).resolves({ logGroups: [describedGroup(GROUP_NAME)] });
      logsMock.on(ListTagsForResourceCommand).resolves({ tags: { env: 'dev', cost: '7' } });

      // Act
      await service.setTags(GROUP_NAME, { tags: { env: 'prod' }, loaded: { env: 'dev' } });

      // Assert
      expect(logsMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
      expect(logsMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: GROUP_ARN,
        tags: { env: 'prod' },
      });
    });

    it('should make no tag calls when the tags did not change', async () => {
      // Arrange
      logsMock.on(DescribeLogGroupsCommand).resolves({ logGroups: [describedGroup(GROUP_NAME)] });
      logsMock.on(ListTagsForResourceCommand).resolves({ tags: { env: 'dev' } });

      // Act
      await service.setTags(GROUP_NAME, { tags: { env: 'dev' } });

      // Assert
      expect(logsMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
      expect(logsMock.commandCalls(TagResourceCommand)).toHaveLength(0);
    });
  });

  describe('listLogStreams', () => {
    it('should order by last event time, newest first, when there is no prefix', async () => {
      // Arrange
      logsMock.on(DescribeLogStreamsCommand).resolves({
        logStreams: [{ logStreamName: STREAM_NAME, lastEventTimestamp: EVENT_MS }],
        nextToken: 'more',
      });

      // Act
      const page = await service.listLogStreams(GROUP_NAME);

      // Assert
      expect(logsMock.commandCalls(DescribeLogStreamsCommand)[0]?.args[0].input).toEqual({
        logGroupName: GROUP_NAME,
        limit: 50,
        nextToken: undefined,
        orderBy: 'LastEventTime',
        descending: true,
      });
      expect(page.nextToken).toBe('more');
      expect(page.logStreams[0]?.lastEventTime).toBe('2026-11-14T10:31:05.456Z');
    });

    it('should order by name when a prefix is given, since LastEventTime refuses one', async () => {
      // Arrange
      logsMock.on(DescribeLogStreamsCommand).resolves({ logStreams: [] });

      // Act
      const page = await service.listLogStreams(GROUP_NAME, { prefix: '2026/', nextToken: 't' });

      // Assert
      expect(logsMock.commandCalls(DescribeLogStreamsCommand)[0]?.args[0].input).toEqual({
        logGroupName: GROUP_NAME,
        limit: 50,
        nextToken: 't',
        logStreamNamePrefix: '2026/',
        orderBy: 'LogStreamName',
      });
      expect(page).toEqual({ logStreams: [], nextToken: null });
    });

    it('should create a stream in the group', async () => {
      // Arrange
      logsMock.on(CreateLogStreamCommand).resolves({});

      // Act
      await service.createLogStream(GROUP_NAME, STREAM_NAME);

      // Assert
      expect(logsMock.commandCalls(CreateLogStreamCommand)[0]?.args[0].input).toEqual({
        logGroupName: GROUP_NAME,
        logStreamName: STREAM_NAME,
      });
    });
  });

  describe('getLogEvents', () => {
    it('should pass the paging options through and return both tokens', async () => {
      // Arrange
      logsMock.on(GetLogEventsCommand).resolves({
        events: [{ timestamp: EVENT_MS, ingestionTime: INGESTION_MS, message: 'hello' }],
        nextForwardToken: 'f/1',
        nextBackwardToken: 'b/1',
      });

      // Act
      const page = await service.getLogEvents(GROUP_NAME, STREAM_NAME, {
        startFromHead: true,
        nextToken: 'b/0',
        startTime: 1,
        endTime: 2,
        limit: 100,
      });

      // Assert
      expect(logsMock.commandCalls(GetLogEventsCommand)[0]?.args[0].input).toEqual({
        logGroupName: GROUP_NAME,
        logStreamName: STREAM_NAME,
        startFromHead: true,
        nextToken: 'b/0',
        startTime: 1,
        endTime: 2,
        limit: 100,
      });
      expect(page).toEqual({
        events: [
          {
            timestamp: '2026-11-14T10:31:05.456Z',
            ingestionTime: '2026-11-14T10:31:05.576Z',
            message: 'hello',
          },
        ],
        nextForwardToken: 'f/1',
        nextBackwardToken: 'b/1',
      });
    });
  });

  describe('filterLogEvents', () => {
    it('should send the pattern and stream names and return the next token', async () => {
      // Arrange
      logsMock.on(FilterLogEventsCommand).resolves({
        events: [{ eventId: 'e-1', logStreamName: STREAM_NAME, timestamp: EVENT_MS, message: 'x' }],
        nextToken: 'next',
      });

      // Act
      const page = await service.filterLogEvents(GROUP_NAME, {
        filterPattern: '{ $.level = "ERROR" }',
        logStreamNames: [STREAM_NAME],
        limit: 50,
      });

      // Assert
      expect(logsMock.commandCalls(FilterLogEventsCommand)[0]?.args[0].input).toMatchObject({
        logGroupName: GROUP_NAME,
        filterPattern: '{ $.level = "ERROR" }',
        logStreamNames: [STREAM_NAME],
        limit: 50,
      });
      expect(page.nextToken).toBe('next');
      expect(page.events[0]).toMatchObject({ id: 'e-1', logStreamName: STREAM_NAME });
    });

    it('should leave out an empty pattern and an empty stream list', async () => {
      // Arrange
      logsMock.on(FilterLogEventsCommand).resolves({ events: [] });

      // Act
      const page = await service.filterLogEvents(GROUP_NAME, {
        filterPattern: '',
        logStreamNames: [],
      });

      // Assert
      const input = logsMock.commandCalls(FilterLogEventsCommand)[0]?.args[0].input;
      expect(input?.filterPattern).toBeUndefined();
      expect(input?.logStreamNames).toBeUndefined();
      expect(page).toEqual({ events: [], nextToken: null });
    });
  });
});
