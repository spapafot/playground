import type { ModelSelection } from '../../../components/model-selection';
import type {
  CreateEvaluationJobInput,
  EvaluationDatasetInput,
  EvaluationTaskType,
} from '../../build-assess-types';
import { TASK_METRICS, type TaskMetric } from '../evaluation-options';
import {
  type CommonEvaluationErrors,
  type CommonEvaluationValues,
  datasetNameOf,
  datasetUriError,
  initialCommonValues,
  toCommonInput,
  validateCommonValues,
} from '../form/common-form';

const JOB_NAME_PREFIX = 'evaluation-job-quick-start';
const DEFAULT_TASK_TYPE: EvaluationTaskType = 'Generation';
export const MAX_DESCRIPTION_LENGTH = 200;

/** One metric with the prompts it is computed for. */
export interface MetricRow {
  metric: string;
  usesOwnDataset: boolean;
  builtInDatasets: string[];
  ownDatasetS3Uri: string;
}

export interface ProgrammaticValues extends CommonEvaluationValues {
  model: ModelSelection | null;
  taskType: EvaluationTaskType;
  rows: MetricRow[];
}

export interface MetricRowErrors {
  builtInDatasets?: string;
  ownDatasetS3Uri?: string;
}

export interface ProgrammaticErrors extends CommonEvaluationErrors {
  model?: string;
  noMetrics?: string;
  rows: MetricRowErrors[];
}

export function taskMetric(taskType: EvaluationTaskType, metric: string): TaskMetric | undefined {
  return TASK_METRICS[taskType].find(({ value }) => value === metric);
}

/** A metric starts with every built-in dataset that the console offers for it. */
export function toMetricRow({ value, datasets }: TaskMetric): MetricRow {
  return {
    metric: value,
    usesOwnDataset: false,
    builtInDatasets: datasets.map((dataset) => dataset.value),
    ownDatasetS3Uri: '',
  };
}

export function initialProgrammaticValues(now: Date): ProgrammaticValues {
  return {
    ...initialCommonValues(JOB_NAME_PREFIX, now),
    model: null,
    taskType: DEFAULT_TASK_TYPE,
    rows: TASK_METRICS[DEFAULT_TASK_TYPE].map(toMetricRow),
  };
}

/** The first metric of the task that no row has yet. */
export function nextMetric({
  taskType,
  rows,
}: Pick<ProgrammaticValues, 'taskType' | 'rows'>): TaskMetric | undefined {
  return TASK_METRICS[taskType].find(({ value }) => rows.every((row) => row.metric !== value));
}

function validateRow(row: MetricRow): MetricRowErrors {
  if (row.usesOwnDataset) return { ownDatasetS3Uri: datasetUriError(row.ownDatasetS3Uri) };
  return {
    builtInDatasets: row.builtInDatasets.length === 0 ? 'Choose at least one dataset.' : undefined,
  };
}

export function validateProgrammaticForm(values: ProgrammaticValues): ProgrammaticErrors {
  return {
    ...validateCommonValues(values, MAX_DESCRIPTION_LENGTH),
    model: values.model ? undefined : 'Select a model.',
    noMetrics: values.rows.length === 0 ? 'Add at least one metric.' : undefined,
    rows: values.rows.map(validateRow),
  };
}

/** Bedrock takes the metrics of each dataset, while the form has the datasets of each metric. */
export function toDatasets({
  taskType,
  rows,
}: Pick<ProgrammaticValues, 'taskType' | 'rows'>): EvaluationDatasetInput[] {
  const datasets = new Map<string, EvaluationDatasetInput>();
  function add(key: string, metric: string, toDataset: () => { name: string; s3Uri?: string }) {
    const dataset = datasets.get(key) ?? { taskType, ...toDataset(), metricNames: [] };
    dataset.metricNames.push(metric);
    datasets.set(key, dataset);
  }
  for (const { metric, usesOwnDataset, ownDatasetS3Uri: s3Uri, builtInDatasets } of rows) {
    if (usesOwnDataset) {
      add(s3Uri, metric, () => ({
        name: datasetNameOf(
          s3Uri,
          [...datasets.values()].map(({ name }) => name),
        ),
        s3Uri,
      }));
    } else {
      for (const name of builtInDatasets) add(name, metric, () => ({ name }));
    }
  }
  return [...datasets.values()];
}

export function toProgrammaticInput(
  values: ProgrammaticValues,
  roleArn: string,
): CreateEvaluationJobInput {
  return {
    ...toCommonInput(values, roleArn),
    source: { type: 'model', modelIdentifier: values.model?.invocationId ?? '' },
    datasets: toDatasets(values),
  };
}
