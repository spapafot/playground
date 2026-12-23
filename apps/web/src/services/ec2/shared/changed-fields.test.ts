import { describe, expect, it } from 'vitest';

import { changedFields } from './changed-fields';

describe('changedFields', () => {
  it('should answer only the fields that differ, also one that became null', () => {
    // Arrange
    const loaded = { tokens: 'optional', hops: 2 as number | null, tags: 'disabled' };

    // Act
    const changed = changedFields(loaded, { ...loaded, tokens: 'required', hops: null });

    // Assert
    expect(changed).toEqual({ tokens: 'required', hops: null });
  });

  it('should answer nothing for an untouched form', () => {
    expect(changedFields({ tokens: 'optional' }, { tokens: 'optional' })).toEqual({});
  });
});
