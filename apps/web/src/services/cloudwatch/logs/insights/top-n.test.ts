import { describe, expect, it } from 'vitest';

import { buildTopNQuery, DEFAULT_TOP_N_SETTINGS, validateTopN } from './top-n';

describe('Top N', () => {
  it('should rank the values of a field by their log events', () => {
    // Act
    const query = buildTopNQuery({ ...DEFAULT_TOP_N_SETTINGS, contributorField: 'level' });

    // Assert
    expect(query).toBe(
      [
        'filter ispresent(level)',
        '| stats count(*) as events by level',
        '| sort events desc',
        '| limit 10',
      ].join('\n'),
    );
  });

  it('should rank by the sum of a field and quote names with spaces', () => {
    // Act
    const query = buildTopNQuery({
      contributorField: 'user id',
      aggregation: 'sum',
      sumField: 'bytes',
      limit: '3',
    });

    // Assert
    expect(query).toBe(
      [
        'filter ispresent(`user id`)',
        '| stats sum(bytes) as total by `user id`',
        '| sort total desc',
        '| limit 3',
      ].join('\n'),
    );
  });

  it('should ask for the fields and a whole number of contributors', () => {
    // Act
    const errors = validateTopN({
      contributorField: ' ',
      aggregation: 'sum',
      sumField: '',
      limit: '101',
    });

    // Assert
    expect(errors).toEqual({
      contributorField: 'Enter a field name.',
      sumField: 'Enter the field to add up.',
      limit: 'Enter a whole number from 1 to 100.',
    });
  });
});
