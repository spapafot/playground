import { describe, expect, it } from 'vitest';

import {
  batchEvaluationStatus,
  formatKeyType,
  formatStrategyType,
  formatVendor,
  isEvaluationRunning,
  isEvaluationStoppable,
  memoryStatus,
} from './identity-memory-format';

describe('identity-memory-format', () => {
  it('should name the vendors Playground creates and strip the suffix of others', () => {
    expect(formatVendor('GithubOauth2')).toBe('GitHub');
    expect(formatVendor('CustomOauth2')).toBe('Custom provider');
    expect(formatVendor('OktaOauth2')).toBe('Okta');
    expect(formatVendor(null)).toBe('-');
  });

  it('should show the console label of the token vault key types', () => {
    expect(formatKeyType('ServiceManagedKey')).toBe('AWS managed key');
    expect(formatKeyType('CustomerManagedKey')).toBe('Customer managed key');
  });

  it('should read unknown statuses and strategy types in sentence case', () => {
    expect(memoryStatus('SOMETHING_NEW')).toEqual({ type: 'info', label: 'Something new' });
    expect(formatStrategyType('EPISODIC')).toBe('Episodic');
    expect(batchEvaluationStatus(null)).toBeNull();
  });

  it('should treat pending and in progress evaluations as stoppable and stopping as running', () => {
    expect(isEvaluationStoppable('PENDING')).toBe(true);
    expect(isEvaluationStoppable('STOPPING')).toBe(false);
    expect(isEvaluationRunning('STOPPING')).toBe(true);
    expect(isEvaluationRunning('COMPLETED')).toBe(false);
  });
});
