import { describe, expect, it } from 'vitest';

import { definedChanges, mapChanges } from './map-changes';

describe('mapChanges', () => {
  it('should name only the keys that were added, changed or removed', () => {
    // Arrange
    const loaded = { same: '1', changed: '1', removed: '1' };

    // Act
    const changes = mapChanges(loaded, { same: '1', changed: '2', added: '3' });

    // Assert
    expect(changes).toEqual({ changed: '2', added: '3', removed: null });
  });

  it('should answer nothing for a map without a change', () => {
    expect(mapChanges({ a: true }, { a: true })).toBeUndefined();
  });
});

describe('definedChanges', () => {
  it('should leave out the parts without a change', () => {
    expect(definedChanges({ name: 'new', headers: undefined })).toEqual({ name: 'new' });
  });

  it('should answer null when nothing changed', () => {
    expect(definedChanges({ headers: undefined })).toBeNull();
  });
});
