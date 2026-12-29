import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { EMPTY_VALUE } from '../../../../../config';
import type {
  EvaluationDatasetMetrics,
  EvaluationResult,
  MetricSummary,
} from '../../build-assess-types';
import { formatDatasetName } from '../evaluation-options';
import { S3UriLink } from '../S3UriLink';
import { formatScore } from './format-score';

interface MetricRow {
  dataset: EvaluationDatasetMetrics;
  /** Undefined while the job runs, and for a job that wrote no results. */
  result: EvaluationResult | undefined;
  summary: MetricSummary | undefined;
}

function toRow(
  dataset: EvaluationDatasetMetrics,
  results: readonly EvaluationResult[],
  metricName: string,
): MetricRow {
  const result = results.find(
    ({ taskType, datasetName }) =>
      datasetName === dataset.datasetName && taskType === (dataset.taskType ?? taskType),
  );
  return {
    dataset,
    result,
    summary: result?.metrics.find((metric) => metric.metricName === metricName),
  };
}

function describeUnscored({ result, summary }: MetricRow): string {
  if (!result || !summary?.unscoredMessage) return EMPTY_VALUE;
  const unscoredCount = result.recordCount - summary.scoredCount;
  return `${unscoredCount} of ${result.recordCount}: ${summary.unscoredMessage}`;
}

const COLUMNS: TableProps.ColumnDefinition<MetricRow>[] = [
  {
    id: 'dataset',
    header: 'Prompt dataset',
    cell: ({ dataset }) =>
      dataset.datasetS3Uri ? (
        <S3UriLink uri={dataset.datasetS3Uri} />
      ) : (
        formatDatasetName(dataset.datasetName)
      ),
    isRowHeader: true,
  },
  {
    id: 'value',
    header: 'Value',
    cell: ({ result, summary }) => (result ? formatScore(summary?.average ?? null) : EMPTY_VALUE),
  },
  {
    id: 'prompts',
    header: 'Number of prompts',
    cell: ({ result }) => result?.recordCount ?? EMPTY_VALUE,
  },
  {
    id: 'responses',
    header: 'Number of responses',
    cell: ({ result }) => result?.responseCount ?? EMPTY_VALUE,
  },
];

const UNSCORED_COLUMN: TableProps.ColumnDefinition<MetricRow> = {
  id: 'unscored',
  header: 'Prompts without a score',
  cell: describeUnscored,
};

interface MetricContainerProps {
  metricName: string;
  /** The datasets of the job that are scored with the metric. */
  datasets: readonly EvaluationDatasetMetrics[];
  results: readonly EvaluationResult[];
  isLoading: boolean;
}

/** One metric of a job, with a row for each of its prompt datasets. */
export function MetricContainer({
  metricName,
  datasets,
  results,
  isLoading,
}: MetricContainerProps) {
  const rows = datasets.map((dataset) => toRow(dataset, results, metricName));
  const hasUnscoredPrompts = rows.some(({ summary }) => summary?.unscoredMessage);
  return (
    <Container header={<Header variant="h2">{metricName}</Header>}>
      <Table
        variant="borderless"
        items={rows}
        trackBy={({ dataset }) => `${dataset.taskType ?? ''}/${dataset.datasetName}`}
        wrapLines
        loading={isLoading}
        loadingText="Loading the results"
        ariaLabels={{ tableLabel: metricName }}
        columnDefinitions={hasUnscoredPrompts ? [...COLUMNS, UNSCORED_COLUMN] : COLUMNS}
      />
    </Container>
  );
}
