import { describe, expect, it } from 'vitest';
import { permissionStatementId } from './target-access.js';

describe('permissionStatementId', () => {
  it('should name custom buses in the statement ID so rules on two buses differ', () => {
    // Act
    const ids = [
      permissionStatementId('default', 'rule', 'Target1'),
      permissionStatementId('orders-bus', 'rule', 'Target1'),
    ];

    // Assert
    expect(ids).toEqual(['AWSEvents_rule_Target1', 'AWSEvents_orders-bus_rule_Target1']);
  });
});
