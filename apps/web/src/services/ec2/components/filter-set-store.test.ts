import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { deleteFilterSet, saveFilterSet, useStoredFilterSets } from './filter-set-store';

const KEY = 'playground.ec2.test.filterSets';
const query = {
  tokens: [{ propertyKey: 'state', operator: '=', value: 'running' }],
  operation: 'and' as const,
};

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('filter set store', () => {
  it('should keep the sets by name and replace one with the same name', () => {
    // Act
    saveFilterSet(KEY, { name: 'web', query });
    saveFilterSet(KEY, { name: 'api', query });
    saveFilterSet(KEY, { name: 'web', query: { ...query, operation: 'or' } });

    // Assert
    const { result } = renderHook(() => useStoredFilterSets(KEY));
    expect(result.current).toEqual([
      { name: 'api', query },
      { name: 'web', query: { ...query, operation: 'or' } },
    ]);
  });

  it('should remove only the named set', () => {
    // Arrange
    saveFilterSet(KEY, { name: 'web', query });
    saveFilterSet(KEY, { name: 'api', query });

    // Act
    deleteFilterSet(KEY, 'web');

    // Assert
    const { result } = renderHook(() => useStoredFilterSets(KEY));
    expect(result.current.map((filterSet) => filterSet.name)).toEqual(['api']);
  });

  it.each(['not json', '{}', '[{"name": 1}]', '[{"name": "web", "query": {}}]'])(
    'should ignore stored text it did not write: %s',
    (text) => {
      // Arrange
      window.localStorage.setItem(KEY, text);

      // Act
      const { result } = renderHook(() => useStoredFilterSets(KEY));

      // Assert
      expect(result.current).toEqual([]);
    },
  );

  it('should say when the browser refuses to store a set', () => {
    // Arrange
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Quota exceeded');
    });

    // Act and assert
    expect(saveFilterSet(KEY, { name: 'web', query })).toBe(false);
  });
});
