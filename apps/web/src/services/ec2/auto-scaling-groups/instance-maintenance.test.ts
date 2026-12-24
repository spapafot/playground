import { describe, expect, it } from 'vitest';

import {
  maintenanceBehaviorOf,
  type MaintenanceBehavior,
  toMaintenanceDraft,
  toMaintenancePolicy,
  validateMaintenance,
} from './instance-maintenance';

function policy(minHealthyPercentage: number, maxHealthyPercentage: number) {
  return { minHealthyPercentage, maxHealthyPercentage };
}

describe('instance maintenance policy', () => {
  it.each([
    [null, 'none'],
    [policy(100, 110), 'launch-before-terminating'],
    // Auto Scaling then replaces one instance at a time and launches the new one first
    [policy(100, 100), 'launch-before-terminating'],
    [policy(90, 100), 'terminate-and-launch'],
    [policy(90, 120), 'custom'],
  ])('should tell from %o the behavior %s and save it unchanged', (stored, behavior) => {
    // Act
    const draft = toMaintenanceDraft(stored);

    // Assert
    expect(maintenanceBehaviorOf(stored)).toBe(behavior);
    expect(toMaintenancePolicy(draft)).toEqual(stored);
  });

  it.each<[MaintenanceBehavior, object | null]>([
    ['none', null],
    ['launch-before-terminating', policy(100, 110)],
    ['terminate-and-launch', policy(90, 100)],
    ['custom', policy(90, 110)],
  ])('should give a group without a policy valid percentages for %s', (behavior, expected) => {
    // Act
    const draft = { ...toMaintenanceDraft(null), behavior };

    // Assert
    expect(validateMaintenance(draft)).toEqual({});
    expect(toMaintenancePolicy(draft)).toEqual(expected);
  });

  it.each([
    ['', '110', { minHealthy: 'Enter a whole number from 0 to 100.' }],
    ['101', '110', { minHealthy: 'Enter a whole number from 0 to 100.' }],
    ['90', '99', { maxHealthy: 'Enter a whole number from 100 to 200.' }],
    ['50', '151', { maxHealthy: 'Enter at most 100 more than the minimum.' }],
  ])('should refuse the custom percentages "%s" and "%s"', (minHealthy, maxHealthy, errors) => {
    expect(validateMaintenance({ behavior: 'custom', minHealthy, maxHealthy })).toEqual(errors);
  });

  it('should not check a percentage that the behavior does not use', () => {
    expect(
      validateMaintenance({
        behavior: 'launch-before-terminating',
        minHealthy: '',
        maxHealthy: '150',
      }),
    ).toEqual({});
  });
});
