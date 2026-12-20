import { describe, expect, it } from 'vitest';

import {
  CUSTOM_DURATION,
  initialRoleSummaryValues,
  sessionSeconds,
  validateRoleSummary,
} from './role-summary-model';

describe('role summary model', () => {
  it('should start on a preset duration when the role uses one', () => {
    // Act
    const values = initialRoleSummaryValues(null, 7200);

    // Assert
    expect(values).toEqual({ description: '', durationChoice: '7200', customSeconds: '' });
  });

  it('should start on a custom duration when the role uses another one', () => {
    // Act
    const values = initialRoleSummaryValues('Runs jobs', 5400);

    // Assert
    expect(values.durationChoice).toBe(CUSTOM_DURATION);
    expect(sessionSeconds(values)).toBe(5400);
  });

  it('should refuse a description with control characters', () => {
    // Act
    const errors = validateRoleSummary({
      description: 'bad\u0007text',
      durationChoice: '3600',
      customSeconds: '',
    });

    // Assert
    expect(errors.description).toBe('The description can contain only printable characters.');
  });
});
