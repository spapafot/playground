import { describe, expect, it } from 'vitest';

import { findSelectedRow } from './selected-row';

describe('findSelectedRow', () => {
  it('should give the row of the latest list', () => {
    // Arrange
    const selectedItems = [{ id: 'job-1', status: 'Created' }];
    const rows = [
      { id: 'job-0', status: 'Failed' },
      { id: 'job-1', status: 'InProgress' },
    ];

    // Act
    const row = findSelectedRow(rows, selectedItems, 'id');

    // Assert
    expect(row).toEqual({ id: 'job-1', status: 'InProgress' });
  });

  it('should give nothing once the row is gone', () => {
    expect(findSelectedRow([{ id: 'job-0' }], [{ id: 'job-1' }], 'id')).toBeUndefined();
  });

  it('should give nothing without a selection or a list', () => {
    expect(findSelectedRow([{ id: 'job-0' }], [], 'id')).toBeUndefined();
    expect(findSelectedRow(undefined, [{ id: 'job-0' }], 'id')).toBeUndefined();
  });
});
