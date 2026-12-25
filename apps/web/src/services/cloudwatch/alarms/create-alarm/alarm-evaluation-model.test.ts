import { describe, expect, it } from 'vitest';

import {
  createEvaluationValues,
  createMathValues,
  expressionMetricIds,
  isWallClockTimezone,
  nextMetricId,
  toEvaluationSettings,
  validateEvaluation,
} from './alarm-evaluation-model';

const FIVE_MINUTES = 300;
const TWO_MINUTES = 120;
const otherMetric = {
  id: 'm2',
  namespace: 'Playground/orders',
  metricName: 'Requests',
  dimensions: [],
  statistic: 'Sum',
};
const mainMetric = {
  namespace: 'Playground/orders',
  metricName: 'Errors',
  dimensions: [],
  statistic: 'Sum',
};

describe('alarm evaluation model', () => {
  describe('expressionMetricIds', () => {
    it('should name the IDs but not functions, keywords in quotes or numbers', () => {
      // Act
      const ids = expressionMetricIds(
        "SUM([m1, m2]) * 100 / IF(m3 > 0, m3, 1) + SEARCH('{x} cpu', 'Sum', 60)",
      );

      // Assert
      expect(ids).toEqual(['m1', 'm2', 'm3']);
    });
  });

  describe('isWallClockTimezone', () => {
    it.each([
      ['', true],
      ['Europe/Athens', true],
      ['+05:30', true],
      ['UTC-03:00', true],
      ['UTC', true],
      ['+05:31', false],
      ['+19:00', false],
      ['GMT+05:30', false],
      ['Z', false],
      ['Mars/Olympus', false],
    ])('should take %j: %s', (timezone, expected) => {
      // Act + Assert
      expect(isWallClockTimezone(timezone)).toBe(expected);
    });
  });

  describe('validateEvaluation', () => {
    it('should take a stored statistic that the form does not know, but not a new one', () => {
      // Arrange
      const stored = { ...otherMetric, statistic: 'tm99' };
      const withMetric = (metric: typeof otherMetric) => ({
        ...createEvaluationValues(),
        math: { ...createMathValues(), expression: 'm1 / m2', otherMetrics: [metric] },
      });

      // Act
      const kept = validateEvaluation(withMetric(stored), FIVE_MINUTES, true, [stored]);
      const changed = validateEvaluation(
        withMetric({ ...stored, statistic: 'tm98' }),
        FIVE_MINUTES,
        true,
        [stored],
      );

      // Assert
      expect(kept.mathMetrics).toBeUndefined();
      expect(changed.mathMetrics).toBe(
        'Enter a statistic such as Average, Sum or p90 for each metric.',
      );
    });

    it('should name the IDs the expression uses that are not metrics of the alarm', () => {
      // Arrange
      const values = {
        ...createEvaluationValues(),
        math: { ...createMathValues(), expression: 'm1 + m2 + m3', otherMetrics: [otherMetric] },
      };

      // Act
      const errors = validateEvaluation(values, FIVE_MINUTES, true);

      // Assert
      expect(errors.expression).toBe(
        'The expression uses m3, which is not a metric of this alarm.',
      );
    });

    it('should refuse a wall clock window on a period it cannot align', () => {
      // Arrange
      const values = { ...createEvaluationValues(), evaluationWindow: 'wallClock' as const };

      // Act
      const errors = validateEvaluation(values, TWO_MINUTES, true);

      // Assert
      expect(errors.evaluationWindow).toMatch(/1 minute, 5 minutes, 1 hour, 1 day or 1 week/);
    });

    it.each(['0', '2881', '1.5', ''])('should refuse a warm-up of %j minutes', (minutes) => {
      // Arrange
      const values = { ...createEvaluationValues(), warmUp: true, warmUpMinutesText: minutes };

      // Act
      const errors = validateEvaluation(values, FIVE_MINUTES, true);

      // Assert
      expect(errors.warmUp).toBe('Enter a whole number of minutes from 1 to 2,880.');
    });
  });

  describe('toEvaluationSettings', () => {
    it('should send the alarm metric first, then the others, the window and the warm-up', () => {
      // Arrange
      const values = {
        ...createEvaluationValues(),
        math: { ...createMathValues(), expression: ' m1 * 100 / m2 ', otherMetrics: [otherMetric] },
        evaluationWindow: 'wallClock' as const,
        warmUp: true,
        warmUpMinutesText: '45',
      };

      // Act
      const settings = toEvaluationSettings(values, mainMetric);

      // Assert
      expect(settings).toEqual({
        math: { expression: 'm1 * 100 / m2', metrics: [{ id: 'm1', ...mainMetric }, otherMetric] },
        wallClockWindow: {},
        warmUp: { minutes: 45, waitForFullPeriod: false },
      });
    });

    it('should leave every setting out by default', () => {
      // Act
      const settings = toEvaluationSettings(createEvaluationValues(), mainMetric);

      // Assert
      expect(settings).toEqual({});
    });
  });

  it('should give the next free metric ID', () => {
    // Act
    const id = nextMetricId({ ...createMathValues(), otherMetrics: [otherMetric] });

    // Assert
    expect(id).toBe('m3');
  });
});
