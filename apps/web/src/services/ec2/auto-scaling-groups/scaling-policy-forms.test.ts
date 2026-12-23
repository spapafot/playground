import { describe, expect, it } from 'vitest';

import { policyActions } from './asg-format';
import { policy, scalingAlarm } from './asg-test-data';
import {
  createAlarmPolicyDraft,
  toAlarmPolicyChanges,
  toAlarmPolicyDraft,
  toAlarmPolicyInput,
  validateAlarmPolicy,
  withAddedStep,
  withAlarm,
  withoutStep,
  type AlarmPolicyDraft,
} from './scaling-policy-forms';

const HIGH = scalingAlarm();
const LOW = scalingAlarm({
  alarmName: 'cpu-low',
  comparisonOperator: 'LessThanThreshold',
  threshold: 30,
});

const NEW_POLICY = { isNew: true, takenNames: [] };

function stepDraft(alarm = HIGH, changes: Partial<AlarmPolicyDraft> = {}): AlarmPolicyDraft {
  return {
    ...withAlarm(createAlarmPolicyDraft(), alarm),
    policyName: 'steps',
    ...changes,
  };
}

function stepErrors(draft: AlarmPolicyDraft) {
  return validateAlarmPolicy('StepScaling', draft, NEW_POLICY).steps;
}

describe('withAlarm', () => {
  it('should start the first step above the threshold of an alarm on high values', () => {
    expect(stepDraft(HIGH)).toMatchObject({ lowestBound: '70', steps: [{ upperBound: '' }] });
  });

  it('should start the first step below the threshold of an alarm on low values', () => {
    expect(stepDraft(LOW)).toMatchObject({ lowestBound: '', steps: [{ upperBound: '30' }] });
  });

  it('should move the bounds with the threshold of another alarm', () => {
    // Arrange
    const draft = stepDraft(HIGH, {
      steps: [
        { key: 0, upperBound: '80.5', adjustment: '1' },
        { key: 1, upperBound: '', adjustment: '2' },
      ],
    });

    // Act
    const moved = withAlarm(draft, scalingAlarm({ alarmName: 'cpu-90', threshold: 90 }));

    // Assert
    expect(moved.lowestBound).toBe('90');
    expect(moved.steps.map((step) => step.upperBound)).toEqual(['100.5', '']);
  });

  it('should turn the steps around for an alarm that fires on the other side', () => {
    // Arrange
    const draft = stepDraft(HIGH, {
      steps: [
        { key: 0, upperBound: '80', adjustment: '1' },
        { key: 1, upperBound: '', adjustment: '2' },
      ],
    });

    // Act
    const turned = withAlarm(draft, LOW);

    // Assert
    expect(turned).toMatchObject({
      lowestBound: '',
      steps: [
        { upperBound: '20', adjustment: '2' },
        { upperBound: '30', adjustment: '1' },
      ],
    });
    expect(withAlarm(turned, HIGH)).toEqual(draft);
  });

  it('should keep every step of a policy that had no alarm', () => {
    // Arrange
    const withoutAlarm = policy({
      policyType: 'StepScaling',
      targetTracking: null,
      adjustmentType: 'ChangeInCapacity',
      steps: [
        { lowerBound: 0, upperBound: 10, adjustment: 1 },
        { lowerBound: 10, upperBound: null, adjustment: 2 },
      ],
      alarmNames: [],
    });

    // Act
    const draft = withAlarm(toAlarmPolicyDraft(withoutAlarm, undefined), HIGH);

    // Assert
    expect(toAlarmPolicyInput('StepScaling', draft)).toMatchObject({
      alarmName: HIGH.alarmName,
      steps: [
        { lowerBound: 0, upperBound: 10, adjustment: 1 },
        { lowerBound: 10, upperBound: undefined, adjustment: 2 },
      ],
    });
  });

  it('should leave steps on both sides of the threshold where they are', () => {
    const draft = stepDraft(HIGH, {
      lowestBound: '',
      steps: [
        { key: 0, upperBound: '70', adjustment: '1' },
        { key: 1, upperBound: '', adjustment: '4' },
      ],
    });

    expect(withAlarm(draft, LOW)).toMatchObject({
      lowestBound: '',
      steps: [
        { upperBound: '30', adjustment: '1' },
        { upperBound: '', adjustment: '4' },
      ],
    });
  });
});

describe('steps', () => {
  it('should add a step below the others for an alarm on low values', () => {
    const { lowestBound, steps } = withAddedStep(stepDraft(LOW));

    expect(lowestBound).toBe('');
    expect(steps.map((step) => step.upperBound)).toEqual(['', '30']);
  });

  it('should leave the values of a removed last step to the one before it', () => {
    const added = withAddedStep(stepDraft(HIGH));

    const removed = withoutStep(added, added.steps[1]?.key ?? -1);

    expect(removed.steps.map((step) => step.upperBound)).toEqual(['']);
  });
});

describe('validateAlarmPolicy', () => {
  it('should ask for the bound between two steps', () => {
    expect(stepErrors(withAddedStep(stepDraft(HIGH)))).toEqual([
      'Enter an upper bound. Only the last step can be without one.',
      undefined,
    ]);
  });

  it('should refuse an upper bound that is not above the lower bound', () => {
    // Arrange
    const draft = stepDraft(HIGH, {
      steps: [
        { key: 0, upperBound: '60', adjustment: '1' },
        { key: 1, upperBound: '', adjustment: '2' },
      ],
    });

    // Act and assert
    expect(stepErrors(draft)[0]).toBe('The upper bound must be greater than the lower bound.');
  });

  it('should ask for an open last step above the threshold', () => {
    const draft = stepDraft(HIGH, { steps: [{ key: 0, upperBound: '90', adjustment: '1' }] });

    expect(stepErrors(draft)).toEqual(['Leave the upper bound empty, or enter 70 or less.']);
  });

  it('should refuse to add 0 instances but allow a group of 0', () => {
    const draft = stepDraft(HIGH, { adjustment: '0' });

    expect(validateAlarmPolicy('SimpleScaling', draft, NEW_POLICY).adjustment).toBeDefined();
    expect(
      validateAlarmPolicy('SimpleScaling', { ...draft, action: 'set' }, NEW_POLICY).adjustment,
    ).toBeUndefined();
  });
});

describe('toAlarmPolicyInput', () => {
  it('should send bounds as distances from the threshold and remove as a negative change', () => {
    // Arrange
    const draft = stepDraft(LOW, {
      action: 'remove',
      steps: [
        { key: 1, upperBound: '10.1', adjustment: '2' },
        { key: 0, upperBound: '30', adjustment: '1' },
      ],
    });

    // Act
    const input = toAlarmPolicyInput('StepScaling', draft);

    // Assert
    expect(input).toMatchObject({
      alarmName: 'cpu-low',
      adjustmentType: 'ChangeInCapacity',
      steps: [
        { lowerBound: undefined, upperBound: -19.9, adjustment: -2 },
        { lowerBound: -19.9, upperBound: 0, adjustment: -1 },
      ],
    });
  });

  it('should give back the policy it was read from', () => {
    // Arrange
    const existing = policy({
      policyName: 'steps',
      policyType: 'StepScaling',
      targetTracking: null,
      adjustmentType: 'PercentChangeInCapacity',
      minAdjustmentMagnitude: 2,
      metricAggregationType: 'Maximum',
      steps: [
        { lowerBound: 10, upperBound: null, adjustment: 50 },
        { lowerBound: 0, upperBound: 10, adjustment: 20 },
      ],
      alarmNames: [HIGH.alarmName],
    });

    // Act
    const input = toAlarmPolicyInput('StepScaling', toAlarmPolicyDraft(existing, HIGH));

    // Assert
    expect(input).toEqual({
      policyType: 'StepScaling',
      policyName: 'steps',
      alarmName: HIGH.alarmName,
      adjustmentType: 'PercentChangeInCapacity',
      minAdjustmentMagnitude: 2,
      metricAggregationType: 'Maximum',
      instanceWarmup: 300,
      steps: [
        { lowerBound: 0, upperBound: 10, adjustment: 20 },
        { lowerBound: 10, upperBound: undefined, adjustment: 50 },
      ],
    });
  });
});

describe('toAlarmPolicyChanges', () => {
  const loaded = toAlarmPolicyDraft(
    policy({
      policyName: 'more',
      policyType: 'SimpleScaling',
      targetTracking: null,
      adjustmentType: 'PercentChangeInCapacity',
      scalingAdjustment: 10,
      minAdjustmentMagnitude: 2,
      cooldown: 60,
      alarmNames: [HIGH.alarmName],
    }),
    HIGH,
  );

  it('should send the parts of the action together', () => {
    expect(
      toAlarmPolicyChanges('SimpleScaling', { ...loaded, unit: 'capacity-units' }, loaded),
    ).toEqual({
      policyType: 'SimpleScaling',
      adjustmentType: 'ChangeInCapacity',
      scalingAdjustment: 10,
      minAdjustmentMagnitude: null,
    });
  });

  it('should take a time away when the user empties it', () => {
    expect(toAlarmPolicyChanges('SimpleScaling', { ...loaded, cooldown: '' }, loaded)).toEqual({
      policyType: 'SimpleScaling',
      cooldown: null,
    });
  });
});

describe('policyActions', () => {
  it('should describe each step with the values of the metric', () => {
    // Arrange
    const steps = policy({
      policyType: 'StepScaling',
      targetTracking: null,
      adjustmentType: 'ChangeInCapacity',
      steps: [
        { lowerBound: 0, upperBound: 10, adjustment: 1 },
        { lowerBound: 10, upperBound: null, adjustment: 2 },
      ],
    });

    // Act and assert
    expect(policyActions(steps, HIGH)).toEqual([
      'Add 1 capacity units when 70 <= CPUUtilization < 80',
      'Add 2 capacity units when 80 <= CPUUtilization < +infinity',
    ]);
  });
});
