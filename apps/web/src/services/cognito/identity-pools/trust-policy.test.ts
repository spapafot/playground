import { describe, expect, it } from 'vitest';

import { allowsTagSession } from './trust-policy';

const ASSUME = 'sts:AssumeRoleWithWebIdentity';

function policy(Statement: unknown): string {
  return JSON.stringify({ Version: '2012-10-17', Statement });
}

describe('allowsTagSession', () => {
  it.each([
    ['a list of actions', [{ Effect: 'Allow', Action: [ASSUME, 'sts:TagSession'] }]],
    [
      'a statement of its own',
      [
        { Effect: 'Allow', Action: ASSUME },
        { Effect: 'Allow', Action: 'STS:tagsession' },
      ],
    ],
    ['a wildcard in a single statement', { Effect: 'Allow', Action: 'sts:*' }],
  ])('should accept %s', (_label, statement) => {
    expect(allowsTagSession(policy(statement))).toBe(true);
  });

  it.each([
    ['only the web identity action', [{ Effect: 'Allow', Action: ASSUME }]],
    ['a statement that denies it', [{ Effect: 'Deny', Action: 'sts:TagSession' }]],
    ['no statement', undefined],
  ])('should refuse %s', (_label, statement) => {
    expect(allowsTagSession(policy(statement))).toBe(false);
  });
});
