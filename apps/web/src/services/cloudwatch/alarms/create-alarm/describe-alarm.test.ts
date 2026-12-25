import { describe, expect, it } from 'vitest';

import { type AlarmWizardValues, createInitialValues } from './create-alarm-model';
import { describeAlarm } from './describe-alarm';

function describeConditions(values: Partial<AlarmWizardValues>): string | undefined {
  return describeAlarm({ ...createInitialValues(), ...values }).Conditions;
}

describe('describeAlarm', () => {
  it.each([
    ['LessThanLowerThreshold', 'Lower than the band (width: 3)'],
    ['GreaterThanUpperThreshold', 'Greater than the band (width: 3)'],
    ['LessThanLowerOrGreaterThanUpperThreshold', 'Outside of the band (width: 3)'],
  ] as const)('should say %s in the words of the form', (anomalyOperator, expected) => {
    // Act
    const conditions = describeConditions({
      thresholdType: 'anomaly',
      anomalyOperator,
      bandWidthText: '3',
    });

    // Assert
    expect(conditions).toBe(expected);
  });

  it('should show a static threshold with its symbol', () => {
    // Act
    const conditions = describeConditions({
      thresholdType: 'static',
      comparisonOperator: 'LessThanThreshold',
      thresholdText: '5',
    });

    // Assert
    expect(conditions).toBe('< 5');
  });
});
