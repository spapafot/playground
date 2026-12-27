import { describe, expect, it } from 'vitest';

import type { LimitedCheck } from '../safeguards-types';
import { limitText, renameLimits } from './limited-checks';

const TOPIC_LIMIT: LimitedCheck = {
  list: 'deniedTopics',
  entry: 'Investing',
  prompts: 'NONE',
  responses: 'OFF',
};

describe('limitText', () => {
  it('should name both directions, together when they are the same', () => {
    // Arrange
    const sameLimit: LimitedCheck = { ...TOPIC_LIMIT, entry: 'Tax', prompts: 'OFF' };

    // Act and assert
    expect(limitText([TOPIC_LIMIT, sameLimit], 'deniedTopics', 'Investing')).toBe(
      'Prompts: detect only. Responses: off',
    );
    expect(limitText([TOPIC_LIMIT, sameLimit], 'deniedTopics', 'Tax')).toBe(
      'Prompts and responses: off',
    );
  });

  it('should leave out the direction that works as the entry says', () => {
    expect(limitText([{ ...TOPIC_LIMIT, prompts: null }], 'deniedTopics', 'Investing')).toBe(
      'Responses: off',
    );
  });

  it('should give nothing for an entry of the same name in another list', () => {
    expect(limitText([TOPIC_LIMIT], 'regexes', 'Investing')).toBeUndefined();
  });
});

describe('renameLimits', () => {
  it('should follow a renamed entry and drop the limits of a removed one', () => {
    // Arrange
    const removed: LimitedCheck = { ...TOPIC_LIMIT, entry: 'Tax' };
    const otherList: LimitedCheck = { ...TOPIC_LIMIT, list: 'regexes' };

    // Act
    const limits = renameLimits([TOPIC_LIMIT, removed, otherList], 'deniedTopics', [
      { name: 'Stocks', storedName: 'Investing' },
      { name: 'New topic' },
    ]);

    // Assert
    expect(limits).toEqual([{ ...TOPIC_LIMIT, entry: 'Stocks' }, otherList]);
  });
});
