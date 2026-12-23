import { describe, expect, it } from 'vitest';

import { createRule, TG_ARN } from './load-balancing-test-data';
import {
  emptyCondition,
  emptyRuleDraft,
  toRuleChanges,
  toRuleDraft,
  toRuleInput,
  validateRule,
  type ConditionDraft,
  type ConditionField,
} from './rule-draft';

const LISTENER = { protocol: 'HTTP', port: '80' };

function condition(field: ConditionField, ...values: string[]): ConditionDraft {
  return { ...emptyCondition(field), values: values.map((value) => ({ key: '', value })) };
}

function validate(conditions: ConditionDraft[], priority = '1') {
  return validateRule({ ...emptyRuleDraft(), priority, conditions }, LISTENER, new Set([10]));
}

describe('validateRule', () => {
  it.each([
    ['source-ip', '192.0.2.0', 'Enter a CIDR block such as 192.0.2.0/24.'],
    ['source-ip', '192.0.2.0/24', undefined],
    ['source-ip', '2001:db8::/32', undefined],
    ['http-request-method', 'get', 'Use up to 40 capital letters, - and _.'],
    ['path-pattern', ' ', 'Enter a value.'],
  ] as const)('should check the %s value "%s"', (field, value, expected) => {
    // Act
    const errors = validate([condition(field, value)]);

    // Assert
    expect(errors.conditions[0]?.values).toEqual([expected]);
  });

  it('should count the values of all the conditions together', () => {
    // Arrange
    const conditions = [
      condition('path-pattern', '/a', '/b', '/c'),
      condition('host-header', 'a.example.com', 'b.example.com', 'c.example.com'),
    ];

    // Act
    const errors = validate(conditions);

    // Assert
    expect(errors.conditionsSummary).toBe('A rule can have up to 5 condition values.');
    expect(validate([]).conditionsSummary).toBe('Add at least one condition.');
  });

  it.each([
    ['10', 'This priority is in use.'],
    ['0', 'Enter a priority from 1 to 50000.'],
    ['', 'Enter a priority from 1 to 50000.'],
    ['11', undefined],
  ])('should check the priority "%s"', (priority, expected) => {
    // Act
    const errors = validate([condition('path-pattern', '/a')], priority);

    // Assert
    expect(errors.priority).toBe(expected);
  });
});

describe('toRuleInput', () => {
  it('should keep the header name and the query string pairs of a saved rule', () => {
    // Arrange
    const rule = createRule({
      name: 'canary',
      conditions: [
        {
          field: 'http-header',
          values: ['*Chrome*'],
          queryStrings: [],
          headerName: 'User-Agent',
          isRegex: false,
        },
        {
          field: 'query-string',
          values: ['version=2', 'beta'],
          queryStrings: [
            { key: 'version', value: '2' },
            { key: null, value: 'beta' },
          ],
          headerName: null,
          isRegex: false,
        },
      ],
    });

    // Act
    const input = toRuleInput(toRuleDraft(rule));

    // Assert
    expect(input).toEqual({
      name: 'canary',
      priority: 10,
      conditions: [
        { field: 'http-header', headerName: 'User-Agent', values: ['*Chrome*'] },
        {
          field: 'query-string',
          queryStrings: [{ key: 'version', value: '2' }, { value: 'beta' }],
        },
      ],
      action: { type: 'forward', targetGroups: [{ arn: TG_ARN }] },
    });
  });
});

describe('toRuleChanges', () => {
  const LOADED = toRuleDraft(createRule({ name: 'api' }));

  it.each([
    { part: 'nothing', edit: {}, expected: {} },
    { part: 'a new name', edit: { name: 'web' }, expected: { name: 'web' } },
    { part: 'an emptied name', edit: { name: '' }, expected: { name: '' } },
    { part: 'the priority', edit: { priority: '11' }, expected: { priority: 11 } },
    {
      part: 'the conditions as a whole',
      edit: { conditions: [...LOADED.conditions, condition('path-pattern', '/b')] },
      expected: {
        conditions: [
          { field: 'path-pattern', values: ['/api/*'] },
          { field: 'path-pattern', values: ['/b'] },
        ],
      },
    },
  ])('should send $part', ({ edit, expected }) => {
    // Act
    const changes = toRuleChanges({ ...LOADED, ...edit }, LOADED);

    // Assert
    expect(changes).toEqual(expected);
  });
});
