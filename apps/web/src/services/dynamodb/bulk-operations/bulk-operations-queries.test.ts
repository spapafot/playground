import { describe, expect, it } from 'vitest';

import { TRANSITION_POLL_INTERVAL_MS } from '../dynamodb-queries';
import { createBulkOperation } from '../dynamodb-test-data';
import { bulkOperationsPollInterval } from './bulk-operations-queries';

describe('bulkOperationsPollInterval', () => {
  it('should keep polling while an operation is cancelling', () => {
    // Arrange
    const operations = [
      createBulkOperation('a1b2c3d4', { status: 'CANCELLING' }),
      createBulkOperation('e5f6a7b8', { status: 'COMPLETED' }),
    ];

    // Act
    const interval = bulkOperationsPollInterval(operations);

    // Assert
    expect(interval).toBe(TRANSITION_POLL_INTERVAL_MS);
  });

  it('should stop polling once every operation has settled', () => {
    // Arrange
    const operations = [
      createBulkOperation('a1b2c3d4', { status: 'CANCELLED' }),
      createBulkOperation('e5f6a7b8', { status: 'COMPLETED' }),
    ];

    // Act
    const interval = bulkOperationsPollInterval(operations);

    // Assert
    expect(interval).toBe(false);
  });
});
