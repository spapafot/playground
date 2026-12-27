import type { EvaluationReport } from '../../build-assess-types';

export interface MetricComparison {
  taskType: string;
  datasetName: string;
  metricName: string;
  /** One per evaluation. Undefined when it does not have the metric, null when it has no score. */
  first: number | null | undefined;
  second: number | null | undefined;
}

function metricKey(taskType: string, datasetName: string, metricName: string): string {
  return [taskType, datasetName, metricName].join('/');
}

/** Every metric that one of the evaluations has. An automatic evaluation has one model. */
export function compareMetrics(
  first: EvaluationReport,
  second: EvaluationReport,
): MetricComparison[] {
  const rows = new Map<string, MetricComparison>();
  for (const [side, { results }] of [
    ['first', first],
    ['second', second],
  ] as const) {
    for (const { taskType, datasetName, metrics } of results) {
      for (const { metricName, average } of metrics) {
        const key = metricKey(taskType, datasetName, metricName);
        const row = rows.get(key) ?? {
          taskType,
          datasetName,
          metricName,
          first: undefined,
          second: undefined,
        };
        rows.set(key, { ...row, [side]: average });
      }
    }
  }
  return [...rows.values()];
}

/** Null when one of the evaluations has no score to compare. */
export function scoreDifference({ first, second }: MetricComparison): number | null {
  return typeof first === 'number' && typeof second === 'number' ? second - first : null;
}
