import { describe, expect, it } from 'vitest';

import { createLogGroupSummary } from '../logs-test-data';
import { DEFAULT_QUERY } from './insights-model';
import {
  logGroupsOfClass,
  splitCommands,
  withPatternCommand,
  withStatsCommand,
} from './query-commands';

describe('query commands', () => {
  it('should split a query on pipes outside quotes', () => {
    // Act
    const commands = splitCommands('fields @message | filter @message like "a|b" | limit 5');

    // Assert
    expect(commands).toEqual(['fields @message', 'filter @message like "a|b"', 'limit 5']);
  });

  it('should add the pattern command once', () => {
    // Act
    const once = withPatternCommand(DEFAULT_QUERY);
    const twice = withPatternCommand(once);

    // Assert
    expect(once).toBe(
      'fields @timestamp, @message\n| sort @timestamp desc\n| limit 10000\n| pattern @message',
    );
    expect(twice).toBe(once);
  });

  it('should add stats after dropping the trailing sort and limit', () => {
    // Act
    const query = withStatsCommand(DEFAULT_QUERY);

    // Assert
    expect(query).toBe('fields @timestamp, @message\n| stats count(*) by bin(5m)');
    expect(withStatsCommand(query)).toBe(query);
  });

  it('should offer only the log groups of the chosen class', () => {
    // Arrange
    const groups = [
      createLogGroupSummary('standard'),
      createLogGroupSummary('essentials', { logGroupClass: 'INFREQUENT_ACCESS' }),
      createLogGroupSummary('delivery', { logGroupClass: 'DELIVERY' }),
    ];

    // Act
    const names = logGroupsOfClass(groups, 'INFREQUENT_ACCESS').map((group) => group.name);

    // Assert
    expect(names).toEqual(['essentials']);
  });
});
