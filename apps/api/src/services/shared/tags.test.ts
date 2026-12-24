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

  it('should save only what the user changed since the page was opened', () => {
    // Arrange
    const loaded = { team: 'orders', stage: 'dev', owner: 'ops', old: 'yes' };
    // Elsewhere: stage changed, old removed, cost added
    const current = { team: 'orders', stage: 'prod', owner: 'ops', cost: 'shared' };
    // The user: owner removed, team changed, new added
    const desired = { team: 'billing', stage: 'dev', old: 'yes', new: 'tag' };

    // Act
    const diff = diffTags(current, desired, loaded);

    // Assert
    expect(diff).toEqual({
      removedKeys: ['owner'],
      changedTags: { team: 'billing', new: 'tag' },
    });
  });

  it('should not remove a tag again that is already gone', () => {
    expect(diffTags({}, {}, { team: 'orders' })).toEqual({ removedKeys: [], changedTags: {} });
  });

  it('should never remove the tags that AWS sets', () => {
    // Arrange
    const current = { 'aws:cloudformation:stack-name': 'shop', team: 'orders' };

    // Act and assert
    expect(diffTags(current, {}).removedKeys).toEqual(['team']);
    expect(diffTags(current, {}, current).removedKeys).toEqual(['team']);
  });

  it('should treat a key that every object has as a normal key', () => {
    expect(diffTags({ constructor: 'a' }, {})).toEqual({
      removedKeys: ['constructor'],
      changedTags: {},
    });
  });
});
