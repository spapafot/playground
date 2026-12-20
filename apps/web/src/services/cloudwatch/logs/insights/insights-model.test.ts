import { describe, expect, it } from 'vitest';

import {
  cleanQueryErrorMessage,
  createQueryTab,
  DEFAULT_QUERY,
  discoverFields,
  failedStatusText,
  formatQueryStatistics,
  hasSourceCommand,
  insightsTimestampToIso,
  isQueryRunning,
  parseHistoryQuery,
  planRun,
  toQueryWindow,
} from './insights-model';

const NOW = Date.UTC(2026, 11, 8, 12, 0, 0);
const HOUR_MS = 60 * 60 * 1000;

describe('toQueryWindow', () => {
  it('should end the window now and start it the quick range earlier', () => {
    expect(toQueryWindow('3h', NOW)).toEqual({ startTime: NOW - 3 * HOUR_MS, endTime: NOW });
    expect(toQueryWindow('1w', NOW)).toEqual({ startTime: NOW - 7 * 24 * HOUR_MS, endTime: NOW });
  });

  it('should fall back to one hour for an unknown range', () => {
    expect(toQueryWindow('2y', NOW)).toEqual({ startTime: NOW - HOUR_MS, endTime: NOW });
  });
});

describe('planRun', () => {
  it('should send the selected log groups', () => {
    expect(
      planRun({
        queryText: DEFAULT_QUERY,
        selectedLogGroupNames: ['app'],
        allLogGroupNames: ['app', 'other'],
      }),
    ).toEqual({ logGroupNames: ['app'] });
  });

  it('should send every log group for "All log groups"', () => {
    expect(
      planRun({
        queryText: DEFAULT_QUERY,
        selectedLogGroupNames: [],
        allLogGroupNames: ['a', 'b'],
      }),
    ).toEqual({ logGroupNames: ['a', 'b'] });
  });

  it('should send no log groups for a query with its own SOURCE command', () => {
    expect(
      planRun({
        queryText: '  source logGroups(namePrefix: ["/aws"]) | fields @message',
        selectedLogGroupNames: ['app'],
        allLogGroupNames: [],
      }),
    ).toEqual({ logGroupNames: [] });
  });

  it('should refuse an empty query, no log groups and more than 50 log groups', () => {
    const manyGroups = Array.from({ length: 51 }, (_unused, index) => `group-${index}`);

    expect(planRun({ queryText: ' ', selectedLogGroupNames: [], allLogGroupNames: ['a'] })).toEqual(
      { error: 'Enter a query.' },
    );
    expect(
      planRun({ queryText: DEFAULT_QUERY, selectedLogGroupNames: [], allLogGroupNames: [] }),
    ).toEqual({ error: 'There are no log groups to query. Create a log group first.' });
    expect(
      planRun({
        queryText: DEFAULT_QUERY,
        selectedLogGroupNames: [],
        allLogGroupNames: manyGroups,
      }),
    ).toHaveProperty('error', expect.stringContaining('up to 50 log groups'));
  });
});

describe('query status', () => {
  it('should treat a query as running until it reaches a final status', () => {
    expect(isQueryRunning(undefined)).toBe(true);
    expect(isQueryRunning('Scheduled')).toBe(true);
    expect(isQueryRunning('Running')).toBe(true);
    expect(isQueryRunning('Complete')).toBe(false);
    expect(isQueryRunning('Timeout')).toBe(false);
  });

  it('should explain the final statuses other than Complete', () => {
    expect(failedStatusText('Complete')).toBeNull();
    expect(failedStatusText('Running')).toBeNull();
    expect(failedStatusText('Failed')).toBe('The query failed.');
    expect(failedStatusText('Cancelled')).toBe('The query was cancelled.');
    expect(failedStatusText('Timeout')).toBe('The query timed out.');
  });
});

describe('cleanQueryErrorMessage', () => {
  it('should drop the request details the emulator appends to the message', () => {
    expect(
      cleanQueryErrorMessage(
        'unexpected symbol found <EOF> at line 1 and position 94 (Service: AWSLogs; Status Code: 400; Error Code: MalformedQueryException; Request ID: 1ecbe37e; Proxy: null)',
      ),
    ).toBe('unexpected symbol found <EOF> at line 1 and position 94');
  });

  it('should keep a message without request details', () => {
    expect(cleanQueryErrorMessage('Enter a query.')).toBe('Enter a query.');
  });
});

describe('insightsTimestampToIso', () => {
  it('should read the Logs Insights timestamp as UTC', () => {
    expect(insightsTimestampToIso('2026-12-08 18:07:08.526')).toBe('2026-12-08T18:07:08.526Z');
  });

  it('should answer null for other text, such as a bin() value of another shape', () => {
    expect(insightsTimestampToIso('not a time')).toBeNull();
  });
});

describe('formatQueryStatistics', () => {
  it('should describe the records shown, matched and scanned', () => {
    expect(
      formatQueryStatistics({ recordsMatched: 3, recordsScanned: 1, bytesScanned: 2048 }, 3),
    ).toEqual(['Showing 3 of 3 records matched', '1 record (2.00 KB) scanned']);
  });

  it('should answer no lines without statistics', () => {
    expect(formatQueryStatistics(null, 0)).toEqual([]);
  });
});

describe('discoverFields', () => {
  it('should give each field the share of records that hold it', () => {
    // Arrange
    const records: Record<string, string>[] = [
      { '@message': 'a', level: 'ERROR' },
      { '@message': 'b' },
      { '@message': 'c' },
    ];

    // Act
    const fields = discoverFields(['@message', 'level'], records);

    // Assert
    expect(fields).toEqual([
      { name: '@message', percent: 100 },
      { name: 'level', percent: 33 },
    ]);
  });
});

describe('parseHistoryQuery', () => {
  it('should move the log group of the emulator rewrite back to the filter', () => {
    expect(
      parseHistoryQuery(
        'SOURCE "/aws/lambda/fn" START=1796749629000 END=1796753289999 | fields @message',
      ),
    ).toEqual({ queryText: 'fields @message', logGroupNames: ['/aws/lambda/fn'] });
  });

  it('should move every log group of a query over several groups back to the filter', () => {
    expect(
      parseHistoryQuery(
        'SOURCE "/aws/lambda/fn", "/lc/app" START=1796749629000 END=1796753289999 | stats count()',
      ),
    ).toEqual({ queryText: 'stats count()', logGroupNames: ['/aws/lambda/fn', '/lc/app'] });
  });

  it('should keep any other query as it is', () => {
    expect(parseHistoryQuery('SOURCE logGroups(namePrefix: ["a"]) | fields @message')).toEqual({
      queryText: 'SOURCE logGroups(namePrefix: ["a"]) | fields @message',
      logGroupNames: [],
    });
  });
});

describe('hasSourceCommand', () => {
  it('should find a SOURCE command only at the start of the query', () => {
    expect(hasSourceCommand('SOURCE "a" | fields @message')).toBe(true);
    expect(hasSourceCommand('fields @message | filter @message like /SOURCE/')).toBe(false);
  });
});

describe('createQueryTab', () => {
  it('should number new tabs after the highest existing one', () => {
    // Arrange
    const first = createQueryTab([]);
    const third = createQueryTab([first], { queryText: 'stats count(*)' });

    // Act
    const next = createQueryTab([third]);

    // Assert
    expect(first).toMatchObject({ id: 'query-1', title: 'Query 1', queryText: DEFAULT_QUERY });
    expect(third).toMatchObject({ title: 'Query 2', queryText: 'stats count(*)' });
    expect(next.title).toBe('Query 3');
  });
});
