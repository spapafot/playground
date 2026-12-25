import { describe, expect, it } from 'vitest';

import { createTableSummary } from '../../dynamodb-test-data';
import { buildCapacityUpdate, validateCapacity } from './capacity-form';

const provisionedTable = createTableSummary({
  billingMode: 'PROVISIONED',
  readCapacity: 5,
  writeCapacity: 5,
});

describe('validateCapacity', () => {
  it('should accept any units for an on-demand table', () => {
    // Act
    const errors = validateCapacity({
      billingMode: 'PAY_PER_REQUEST',
      readCapacity: '',
      writeCapacity: 'x',
    });

    // Assert
    expect(errors).toEqual({});
  });

  it('should reject units that are not whole numbers of at least 1', () => {
    // Act
    const errors = validateCapacity({
      billingMode: 'PROVISIONED',
      readCapacity: '0',
      writeCapacity: '2.5',
    });

    // Assert
    expect(errors.readCapacity).toBe('Enter a whole number of at least 1.');
    expect(errors.writeCapacity).toBe('Enter a whole number of at least 1.');
  });
});

describe('buildCapacityUpdate', () => {
  it('should return null when the provisioned units did not change', () => {
    // Act
    const update = buildCapacityUpdate(provisionedTable, {
      billingMode: 'PROVISIONED',
      readCapacity: '5',
      writeCapacity: '5',
    });

    // Assert
    expect(update).toBeNull();
  });

  it('should send only the unit that changed, as the other can have changed elsewhere', () => {
    // Act
    const update = buildCapacityUpdate(provisionedTable, {
      billingMode: 'PROVISIONED',
      readCapacity: '5',
      writeCapacity: '9',
    });

    // Assert
    expect(update).toEqual({ writeCapacity: 9 });
  });

  it('should send both units when an on-demand table becomes provisioned', () => {
    // Act
    const update = buildCapacityUpdate(createTableSummary(), {
      billingMode: 'PROVISIONED',
      readCapacity: '5',
      writeCapacity: '9',
    });

    // Assert
    expect(update).toEqual({ billingMode: 'PROVISIONED', readCapacity: 5, writeCapacity: 9 });
  });

  it('should return null when an on-demand table stays on-demand', () => {
    // Act
    const update = buildCapacityUpdate(createTableSummary(), {
      billingMode: 'PAY_PER_REQUEST',
      readCapacity: '5',
      writeCapacity: '5',
    });

    // Assert
    expect(update).toBeNull();
  });
});
