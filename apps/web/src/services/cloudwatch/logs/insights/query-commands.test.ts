import { describe, expect, it } from 'vitest';

import { createLogGroupSummary } from '../logs-test-data';
import { DEFAULT_QUERY } from './insights-model';
import {
  logGroupsInScope,
  logGroupsOfClass,
  namePrefixError,
  parseNamePrefixes,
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

  it('should split prefixes on commas and drop blanks and repeats', () => {
    // Act
    const prefixes = parseNamePrefixes(' /aws/lambda/ , ,/orders,/aws/lambda/');

    // Assert
    expect(prefixes).toEqual(['/aws/lambda/', '/orders']);
  });

  it.each([
    ['', 'Enter a log group name prefix, or remove the filter.'],
    ['a,b,c,d,e,f', 'Enter up to 5 prefixes.'],
    ['/orders api', 'Log group names use letters, numbers and the characters . - _ / #.'],
    ['/aws/lambda/, app#1', null],
  ])('should check the prefixes %j', (text, expected) => {
    // Act
    const error = namePrefixError(text);

    // Assert
    expect(error).toBe(expected);
  });

  it('should offer the log groups of the class that start with a prefix', () => {
    // Arrange
    const groups = [
      createLogGroupSummary('/aws/lambda/orders'),
      createLogGroupSummary('/aws/ecs/orders'),
      createLogGroupSummary('/aws/lambda/archive', { logGroupClass: 'INFREQUENT_ACCESS' }),
    ];

    // Act
    const withPrefix = logGroupsInScope(groups, 'STANDARD', '/aws/lambda/');
    const withoutFilter = logGroupsInScope(groups, 'STANDARD', null);

    // Assert
    expect(withPrefix.map((group) => group.name)).toEqual(['/aws/lambda/orders']);
    expect(withoutFilter).toHaveLength(2);
  });
});
