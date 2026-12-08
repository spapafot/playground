import { describe, expect, it } from 'vitest';
import { diffTags } from './tags.js';

describe('diffTags', () => {
  it('should remove dropped keys and set new or changed ones only', () => {
    // Arrange
    const current = { team: 'orders', stage: 'dev', owner: 'ops' };
    const desired = { team: 'orders', stage: 'prod', cost: 'shared' };

    // Act
    const diff = diffTags(current, desired);

    // Assert
    expect(diff).toEqual({
      removedKeys: ['owner'],
      changedTags: { stage: 'prod', cost: 'shared' },
    });
  });

  it('should change nothing when the tags are already as desired', () => {
    expect(diffTags({ team: 'orders' }, { team: 'orders' })).toEqual({
      removedKeys: [],
      changedTags: {},
    });
  });
});
