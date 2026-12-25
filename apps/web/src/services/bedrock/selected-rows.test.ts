import { describe, expect, it } from 'vitest';

import { selectedRows } from './selected-rows';

const idOf = (job: { id: string }) => job.id;

describe('selectedRows', () => {
  it('should give the selected rows as the list holds them now', () => {
    // Arrange
    const selection = [{ id: 'a', status: 'InProgress' }];
    const rows = [
      { id: 'a', status: 'Completed' },
      { id: 'b', status: 'InProgress' },
    ];

    // Act
    const selected = selectedRows(rows, selection, idOf);

    // Assert
    expect(selected).toEqual([{ id: 'a', status: 'Completed' }]);
  });

  it('should drop a row that the list lost', () => {
    expect(selectedRows([{ id: 'b' }], [{ id: 'a' }], idOf)).toEqual([]);
  });

  it('should be empty while the list loads or nothing is selected', () => {
    expect(selectedRows(undefined, [{ id: 'a' }], idOf)).toEqual([]);
    expect(selectedRows([{ id: 'a' }], undefined, idOf)).toEqual([]);
  });
});
