import { describe, expect, it } from 'vitest';

import {
  DEFAULT_AUTO_SCALING,
  fromServiceAutoScaling,
  hasAutoScalingErrors,
  newPolicyDraft,
  toAutoScalingInput,
  validateAutoScaling,
  type AutoScalingValues,
  type ScalingPolicyDraft,
} from './auto-scaling-model';

const CPU_POLICY: ScalingPolicyDraft = {
  id: 'cpu',
  policyName: 'cpu',
  metric: 'ECSServiceAverageCPUUtilization',
  targetValue: '0.5',
  scaleOutCooldown: '60',
  scaleInCooldown: '120',
  disableScaleIn: true,
};
const VALUES: AutoScalingValues = {
  enabled: true,
  minCapacity: '1',
  maxCapacity: '4',
  policies: [CPU_POLICY],
};

describe('auto scaling form model', () => {
  it('should send the limits and the policies as numbers', () => {
    expect(hasAutoScalingErrors(validateAutoScaling(VALUES, '2'))).toBe(false);
    expect(toAutoScalingInput(VALUES)).toEqual({
      minCapacity: 1,
      maxCapacity: 4,
      policies: [
        {
          policyName: 'cpu',
          metric: 'ECSServiceAverageCPUUtilization',
          targetValue: 0.5,
          scaleOutCooldown: 60,
          scaleInCooldown: 120,
          disableScaleIn: true,
        },
      ],
    });
  });

  it('should have no errors and no input while auto scaling is off', () => {
    // Arrange
    const values = { ...VALUES, enabled: false, minCapacity: 'x' };

    // Assert
    expect(hasAutoScalingErrors(validateAutoScaling(values, '1'))).toBe(false);
    expect(toAutoScalingInput(values)).toBeUndefined();
  });

  it.each([
    [{ minCapacity: '' }, '1', { minCapacity: 'Enter a whole number.' }],
    [{ maxCapacity: '10001' }, '1', { maxCapacity: 'Enter a number up to 10000.' }],
    [
      { minCapacity: '5' },
      '5',
      { maxCapacity: 'The maximum number of tasks must be at least the minimum.' },
    ],
    [{}, '0', { minCapacity: 'The desired tasks (0) are below this minimum.' }],
    [{}, '9', { maxCapacity: 'The desired tasks (9) are above this maximum.' }],
  ])('should check the limits %j with %s desired tasks', (changes, desiredCount, expected) => {
    expect(validateAutoScaling({ ...VALUES, ...changes }, desiredCount)).toMatchObject(expected);
  });

  it('should refuse a repeated name, a repeated metric and values out of range', () => {
    // Arrange
    const repeated = { ...CPU_POLICY, id: 'other', targetValue: '0', scaleInCooldown: '-1' };

    // Act
    const { policies } = validateAutoScaling({ ...VALUES, policies: [CPU_POLICY, repeated] }, '1');

    // Assert
    expect(policies[1]).toMatchObject({
      policyName: 'The service already has a policy with this name.',
      metric: 'Another policy already follows this metric.',
      targetValue: 'Enter a number above 0, up to 100.',
      scaleInCooldown: 'Enter a whole number.',
    });
  });

  it('should refuse the name of a policy that the form does not show', () => {
    // Act
    const { policies } = validateAutoScaling(VALUES, '1', ['cpu']);

    // Assert
    expect(policies[0]?.policyName).toBe('The service already has a policy with this name.');
  });

  it('should give a second policy the metric that is still free', () => {
    expect(newPolicyDraft([CPU_POLICY]).metric).toBe('ECSServiceAverageMemoryUtilization');
  });

  it('should fill the form with the target tracking policies of a service', () => {
    // Arrange
    const policy = {
      policyName: 'cpu',
      policyType: 'TargetTrackingScaling',
      metric: 'ECSServiceAverageCPUUtilization',
      targetValue: 0.5,
      scaleOutCooldown: 60,
      scaleInCooldown: 120,
      disableScaleIn: true,
      alarmNames: [],
    };
    const stepPolicy = { ...policy, policyName: 'step', policyType: 'StepScaling', metric: null };

    // Act
    const values = fromServiceAutoScaling({
      minCapacity: 1,
      maxCapacity: 4,
      policies: [policy, stepPolicy],
      activities: [],
    });

    // Assert
    expect(values).toEqual(VALUES);
    expect(fromServiceAutoScaling(null)).toEqual(DEFAULT_AUTO_SCALING);
  });
});
