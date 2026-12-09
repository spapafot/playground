import { describe, expect, it } from 'vitest';

import { nextSort, pageRange, pageSlice, sortItems, totalPageCount } from './table-state';

describe('pageRange', () => {
  it('should list every page when they fit in seven slots', () => {
    expect(pageRange(1, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('should show the first five pages and the last one on the first page', () => {
    expect(pageRange(1, 36)).toEqual([1, 2, 3, 4, 5, 'dots', 36]);
  });

  it('should show dots on both sides in the middle', () => {
    expect(pageRange(18, 36)).toEqual([1, 'dots', 17, 18, 19, 'dots', 36]);
  });

  it('should show the last five pages on the last page', () => {
    expect(pageRange(36, 36)).toEqual([1, 'dots', 32, 33, 34, 35, 36]);
  });
});

describe('sortItems', () => {
  const items = [
    { name: 'item 10', updated: undefined },
    { name: 'item 2', updated: new Date('2026-12-01') },
    { name: 'item 1', updated: new Date('2026-12-05') },
  ];

  it('should compare numbers inside text naturally', () => {
    // Act
    const sorted = sortItems(items, (item) => item.name, 'ascending');

    // Assert
    expect(sorted.map((item) => item.name)).toEqual(['item 1', 'item 2', 'item 10']);
  });

  it('should keep missing values last when sorting descending', () => {
    // Act
    const sorted = sortItems(items, (item) => item.updated, 'descending');

    // Assert
    expect(sorted.map((item) => item.name)).toEqual(['item 1', 'item 2', 'item 10']);
  });
});

describe('nextSort', () => {
  it('should cycle from ascending to descending to unsorted', () => {
    const ascending = nextSort(undefined, 'name');
    const descending = nextSort(ascending, 'name');

    expect(ascending).toEqual({ columnId: 'name', direction: 'ascending' });
    expect(descending).toEqual({ columnId: 'name', direction: 'descending' });
    expect(nextSort(descending, 'name')).toBeUndefined();
    expect(nextSort(descending, 'size')).toEqual({ columnId: 'size', direction: 'ascending' });
  });
});

describe('paging helpers', () => {
  it('should count at least one page and slice a 1-based page', () => {
    expect(totalPageCount(0, 10)).toBe(1);
    expect(totalPageCount(21, 10)).toBe(3);
    expect(pageSlice([1, 2, 3, 4, 5], 2, 2)).toEqual([3, 4]);
  });
});
