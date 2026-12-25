import { describe, expect, it } from 'vitest';

import { currentSelection } from './current-selection';

interface Row {
  id: string;
  status: string;
}

const keyOf = (row: Row) => row.id;

describe('currentSelection', () => {
  it('should answer the selected rows with their status of now, without those that are gone', () => {
    // Arrange
    const selected = [
      { id: 'a', status: 'CREATING' },
      { id: 'b', status: 'READY' },
    ];
    const rows = [
      { id: 'a', status: 'READY' },
      { id: 'c', status: 'READY' },
    ];

    // Act and assert
    expect(currentSelection(rows, selected, keyOf)).toEqual([{ id: 'a', status: 'READY' }]);
  });

  it('should answer no rows before the list is loaded', () => {
    expect(currentSelection(undefined, undefined, keyOf)).toEqual([]);
  });
});
