import { describe, expect, it } from 'vitest';

import { joinLogWidgetQuery, splitLogWidgetQuery } from './log-widget';

describe('splitLogWidgetQuery', () => {
  it('should take each SOURCE command as a log group and keep the rest of the query', () => {
    const query = 'SOURCE \'/aws/lambda/a\' | SOURCE "/app" | fields @message | limit 5';

    expect(splitLogWidgetQuery(query)).toEqual({
      logGroupNames: ['/aws/lambda/a', '/app'],
      queryString: 'fields @message | limit 5',
    });
  });

  it('should leave a query without SOURCE as it is', () => {
    expect(splitLogWidgetQuery('fields @message')).toEqual({
      logGroupNames: [],
      queryString: 'fields @message',
    });
  });

  it('should write the groups back as SOURCE commands', () => {
    expect(joinLogWidgetQuery(['/a', '/b'], ' fields @message ')).toBe(
      "SOURCE '/a' | SOURCE '/b' | fields @message",
    );
  });
});
