import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../../../config';
import type { EvaluationReport } from '../../build-assess-types';
import { formatDatasetName, formatMetric, formatTaskType } from '../evaluation-options';
import { formatScore } from '../report/format-score';
import { compareMetrics, type MetricComparison, scoreDifference } from './compare-metrics';

function formatDifference(comparison: MetricComparison): string {
  const difference = scoreDifference(comparison);
  if (difference === null) return EMPTY_VALUE;
  return `${difference > 0 ? '+' : ''}${formatScore(difference)}`;
}

function scoreText(score: number | null | undefined): string {
  return score === undefined ? EMPTY_VALUE : formatScore(score);
}

interface MetricsComparisonProps {
  firstName: string;
  secondName: string;
  firstReport: EvaluationReport;
  secondReport: EvaluationReport;
}

/** No colors for better or worse: a low toxicity is good, a low accuracy is not. */
export function MetricsComparison({
  firstName,
  secondName,
  firstReport,
  secondReport,
}: MetricsComparisonProps) {
  return (
    <Table
      variant="container"
      items={compareMetrics(firstReport, secondReport)}
      trackBy={({ taskType, datasetName, metricName }) =>
        `${taskType}/${datasetName}/${metricName}`
      }
      wrapLines
      ariaLabels={{ tableLabel: 'Metrics comparison' }}
      header={
        <Header
          variant="h2"
          description="Metrics are matched by task type and by the name of the prompt dataset."
        >
          Metrics comparison
        </Header>
      }
      empty={
        <EmptyState
          title="No results"
          description="Neither of the evaluations wrote results to its S3 location."
        />
      }
      columnDefinitions={[
        {
          id: 'metric',
          header: 'Metric',
          cell: ({ metricName }) => formatMetric(metricName),
          isRowHeader: true,
        },
        { id: 'taskType', header: 'Task type', cell: ({ taskType }) => formatTaskType(taskType) },
        {
          id: 'dataset',
          header: 'Prompt dataset',
          cell: ({ datasetName }) => formatDatasetName(datasetName),
        },
        { id: 'first', header: firstName, cell: ({ first }) => scoreText(first) },
        { id: 'second', header: secondName, cell: ({ second }) => scoreText(second) },
        { id: 'difference', header: 'Difference', cell: formatDifference },
      ]}
    />
  );
}
