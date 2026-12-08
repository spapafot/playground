import {
  CloudWatchLogsClient,
  DescribeQueriesCommand,
  GetQueryResultsCommand,
  StartQueryCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createInsightsService, QUERY_HISTORY_SIZE, toQueryResult } from './insights-service.js';

const QUERY_ID = '00000000-0000-4000-8000-000000000006';
const POINTER = 'hotstore:eyJraW5kIjoiTG9nUmVjb3JkUG9pbnRlciJ9';

const logsMock = mockClient(CloudWatchLogsClient);
const service = createInsightsService(() => new CloudWatchLogsClient({ region: 'us-east-1' }));

beforeEach(() => {
  logsMock.reset();
});

describe('toQueryResult', () => {
  it('should turn result rows into records without the record pointer', () => {
    // Arrange
    const results = [
      [
        { field: '@timestamp', value: '2026-12-08 18:07:08.526' },
        { field: '@message', value: 'second' },
        { field: '@ptr', value: POINTER },
      ],
      [
        { field: '@timestamp', value: '2026-12-08 18:07:07.526' },
        { field: 'level', value: 'ERROR' },
        { field: '@ptr', value: POINTER },
      ],
    ];

    // Act
    const result = toQueryResult(QUERY_ID, 'Complete', results, {
      recordsMatched: 2,
      recordsScanned: 3,
      bytesScanned: 91,
    });

    // Assert
    expect(result).toEqual({
      id: QUERY_ID,
      status: 'Complete',
      fields: ['@timestamp', '@message', 'level'],
      records: [
        { '@timestamp': '2026-12-08 18:07:08.526', '@message': 'second' },
        { '@timestamp': '2026-12-08 18:07:07.526', level: 'ERROR' },
      ],
      statistics: { recordsMatched: 2, recordsScanned: 3, bytesScanned: 91 },
    });
  });

  it('should answer no records and no statistics while the query is scheduled', () => {
    // Act
    const result = toQueryResult(QUERY_ID, 'Scheduled', undefined, undefined);

    // Assert
    expect(result).toEqual({
      id: QUERY_ID,
      status: 'Scheduled',
      fields: [],
      records: [],
      statistics: null,
    });
  });
});

describe('startQuery', () => {
  it('should send the time range in whole seconds that cover it, with the log groups', async () => {
    // Arrange
    logsMock.on(StartQueryCommand).resolves({ queryId: QUERY_ID });

    // Act
    const queryId = await service.startQuery({
      queryString: 'fields @timestamp, @message',
      logGroupNames: ['/aws/lambda/orders'],
      startTime: 1_796_749_629_500,
      endTime: 1_796_753_229_500,
      limit: 100,
    });

    // Assert
    expect(queryId).toBe(QUERY_ID);
    expect(logsMock.commandCalls(StartQueryCommand)[0]?.args[0].input).toEqual({
      queryString: 'fields @timestamp, @message',
      logGroupIdentifiers: ['/aws/lambda/orders'],
      startTime: 1_796_749_629,
      endTime: 1_796_753_230,
      limit: 100,
    });
  });

  it('should leave the log groups out for a query that names them in SOURCE', async () => {
    // Arrange
    logsMock.on(StartQueryCommand).resolves({ queryId: QUERY_ID });

    // Act
    await service.startQuery({
      queryString: 'SOURCE logGroups(namePrefix: ["/aws"]) START=-1h END=0s | fields @message',
      logGroupNames: [],
      startTime: 0,
      endTime: 1000,
    });

    // Assert
    expect(
      logsMock.commandCalls(StartQueryCommand)[0]?.args[0].input.logGroupIdentifiers,
    ).toBeUndefined();
  });
});

describe('getQueryResults', () => {
  it('should answer the status and records of the query', async () => {
    // Arrange
    logsMock.on(GetQueryResultsCommand).resolves({
      status: 'Running',
      results: [[{ field: '@message', value: 'hello' }]],
    });

    // Act
    const result = await service.getQueryResults(QUERY_ID);

    // Assert
    expect(result).toMatchObject({
      id: QUERY_ID,
      status: 'Running',
      records: [{ '@message': 'hello' }],
    });
    expect(logsMock.commandCalls(GetQueryResultsCommand)[0]?.args[0].input).toEqual({
      queryId: QUERY_ID,
    });
  });
});

describe('listQueries', () => {
  it('should answer the newest queries first', async () => {
    // Arrange
    logsMock.on(DescribeQueriesCommand).resolves({
      queries: [
        {
          queryId: 'older',
          queryString: 'SOURCE "app" START=1 END=2 | fields @message',
          status: 'Complete',
          createTime: Date.UTC(2026, 11, 8, 10, 0, 0),
          logGroupName: 'app',
        },
        {
          queryId: 'newer',
          queryString: 'stats count(*)',
          status: 'Failed',
          createTime: Date.UTC(2026, 11, 8, 11, 0, 0),
        },
      ],
    });

    // Act
    const queries = await service.listQueries();

    // Assert
    expect(queries).toEqual([
      {
        id: 'newer',
        queryString: 'stats count(*)',
        status: 'Failed',
        createTime: '2026-12-08T11:00:00.000Z',
        logGroupName: null,
      },
      {
        id: 'older',
        queryString: 'SOURCE "app" START=1 END=2 | fields @message',
        status: 'Complete',
        createTime: '2026-12-08T10:00:00.000Z',
        logGroupName: 'app',
      },
    ]);
    expect(logsMock.commandCalls(DescribeQueriesCommand)[0]?.args[0].input).toEqual({
      maxResults: QUERY_HISTORY_SIZE,
    });
  });
});
