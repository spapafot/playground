import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';

import { EMPTY_VALUE } from '../../../../../config';
import type { EvaluationResult } from '../../build-assess-types';
import { formatMetric } from '../evaluation-options';
import { formatScore } from './format-score';

/** The average of each metric over the prompts that have a score. */
export function MetricsTable({ result }: { result: EvaluationResult }) {
  return (
    <Table
      variant="embedded"
      items={result.metrics}
      trackBy="metricName"
      wrapLines
      ariaLabels={{ tableLabel: `Metrics of ${result.datasetName}` }}
      header={<Header variant="h3">Metrics</Header>}
      empty="No metrics"
      columnDefinitions={[
        {
          id: 'metric',
          header: 'Metric',
          cell: ({ metricName }) => formatMetric(metricName),
          isRowHeader: true,
        },
        { id: 'average', header: 'Average score', cell: ({ average }) => formatScore(average) },
        {
          id: 'scored',
          header: 'Prompts scored',
          cell: ({ scoredCount }) => `${scoredCount} of ${result.recordCount}`,
        },
        {
          id: 'reason',
          header: 'Why prompts have no score',
          cell: ({ unscoredMessage }) => unscoredMessage ?? EMPTY_VALUE,
        },
      ]}
    />
  );
}
