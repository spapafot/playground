import { describe, expect, it } from 'vitest';

import { createResult } from '../../build-assess-test-data';
import { compareMetrics, scoreDifference } from './compare-metrics';

function metric(metricName: string, average: number | null) {
  return { metricName, average, scoredCount: average === null ? 0 : 1, unscoredMessage: null };
}

describe('compareMetrics', () => {
  it('should put the scores of the same dataset and metric in one row', () => {
    const rows = compareMetrics(
      { results: [createResult({ metrics: [metric('Builtin.Accuracy', 0.25)] })] },
      { results: [createResult({ metrics: [metric('Builtin.Accuracy', 0.75)] })] },
    );

    expect(rows).toEqual([
      {
        taskType: 'QuestionAndAnswer',
        datasetName: 'Builtin.BoolQ',
        metricName: 'Builtin.Accuracy',
        first: 0.25,
        second: 0.75,
      },
    ]);
    expect(rows.map(scoreDifference)).toEqual([0.5]);
  });

  it('should keep a metric that only one evaluation has', () => {
    const rows = compareMetrics(
      { results: [createResult({ metrics: [metric('Builtin.Accuracy', 1)] })] },
      { results: [createResult({ datasetName: 'prompts', metrics: [metric('Tone', null)] })] },
    );

    expect(rows.map(({ metricName, first, second }) => [metricName, first, second])).toEqual([
      ['Builtin.Accuracy', 1, undefined],
      ['Tone', undefined, null],
    ]);
    expect(rows.map(scoreDifference)).toEqual([null, null]);
  });
});
