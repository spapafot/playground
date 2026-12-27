import { describe, expect, it } from 'vitest';

import {
  type CustomMetricDraft,
  type CustomMetricsValues,
  toCustomMetricsInput,
  validateCustomMetrics,
} from './custom-metrics';

const METRIC: CustomMetricDraft = {
  name: 'Politeness',
  instructions: 'Rate {{prediction}}',
  hasRatingScale: true,
  scaleType: 'string',
  ratings: [{ value: ' low ', definition: ' Rude ' }],
};
const MODEL = { invocationId: 'lc-model' } as CustomMetricsValues['evaluatorModel'];

describe('custom metrics', () => {
  it('should refuse a second metric with the same name', () => {
    // Act
    const { metrics } = validateCustomMetrics(
      { evaluatorModel: MODEL, metrics: [METRIC, METRIC] },
      'prediction',
    );

    // Assert
    expect(metrics.map(({ name }) => name)).toEqual([
      undefined,
      'Another custom metric has this name.',
    ]);
  });

  it('should send text values trimmed and no scale when it is turned off', () => {
    // Act
    const input = toCustomMetricsInput({
      evaluatorModel: MODEL,
      metrics: [METRIC, { ...METRIC, name: 'Free', hasRatingScale: false }],
    });

    // Assert
    expect(input?.metrics.map(({ ratingScale }) => ratingScale)).toEqual([
      [{ definition: 'Rude', value: 'low' }],
      undefined,
    ]);
  });

  it('should ignore the ratings of a scale that is turned off', () => {
    // Act
    const metric = { ...METRIC, hasRatingScale: false, ratings: [{ value: '', definition: '' }] };
    const { metrics } = validateCustomMetrics(
      { evaluatorModel: MODEL, metrics: [metric] },
      'prediction',
    );

    // Assert
    expect(metrics[0]?.ratings).toEqual([]);
  });

  it('should send nothing for an evaluator model without metrics', () => {
    // Assert
    expect(toCustomMetricsInput({ evaluatorModel: MODEL, metrics: [] })).toBeUndefined();
  });
});
