import type { ModelSelection } from '../../components/model-selection';
import { isS3Uri } from '../../components/s3-location';
import { serviceRoleError, type ServiceRoleChoice } from '../../components/service-role';
import { BUILT_IN_DATASETS, metricOptionsFor } from '../build-assess-format';
import type { CreateEvaluationJobInput, EvaluationTaskType } from '../build-assess-types';

// Bedrock's patterns for evaluation job names and dataset names
const JOB_NAME_PATTERN = /^[a-z0-9](-*[a-z0-9]){0,62}$/;
const DATASET_NAME_PATTERN = /^[0-9a-zA-Z-_.]+$/;
const MAX_DATASET_NAME_LENGTH = 63;
const MAX_DESCRIPTION_LENGTH = 200;
const JSONL_SUFFIX = '.jsonl';

export const JOB_NAME_CONSTRAINT =
  'Up to 63 lowercase letters, numbers and hyphens. Start and end with a letter or number.';
export const DATASET_NAME_CONSTRAINT =
  'Up to 63 letters, numbers, hyphens, underscores and periods.';

export type DatasetSource = 'builtin' | 'custom';

export interface EvaluationFormValues {
  jobName: string;
  description: string;
  model: ModelSelection | null;
  taskType: EvaluationTaskType;
  metricNames: string[];
  datasetSource: DatasetSource;
  builtInDataset: string;
  customDatasetName: string;
  customDatasetS3Uri: string;
  outputS3Uri: string;
  serviceRole: ServiceRoleChoice;
}

export interface EvaluationFormErrors {
  jobName: string | null;
  description: string | null;
  model: string | null;
  metricNames: string | null;
  customDatasetName: string | null;
  customDatasetS3Uri: string | null;
  outputS3Uri: string | null;
  serviceRole: string | null;
}

const DEFAULT_TASK_TYPE: EvaluationTaskType = 'QuestionAndAnswer';

function firstBuiltInDataset(taskType: EvaluationTaskType): string {
  return BUILT_IN_DATASETS[taskType][0]?.value ?? '';
}

export function initialEvaluationValues(roleName: string): EvaluationFormValues {
  return {
    jobName: '',
    description: '',
    model: null,
    taskType: DEFAULT_TASK_TYPE,
    metricNames: metricOptionsFor(DEFAULT_TASK_TYPE).map((option) => option.value),
    datasetSource: 'builtin',
    builtInDataset: firstBuiltInDataset(DEFAULT_TASK_TYPE),
    customDatasetName: '',
    customDatasetS3Uri: '',
    outputS3Uri: '',
    serviceRole: { mode: 'new', roleName },
  };
}

/** A new task type offers its own datasets and metrics. */
export function withTaskType(
  values: EvaluationFormValues,
  taskType: EvaluationTaskType,
): EvaluationFormValues {
  const metrics = metricOptionsFor(taskType).map((option) => option.value);
  return {
    ...values,
    taskType,
    metricNames: values.metricNames.filter((metric) => metrics.includes(metric)),
    builtInDataset: firstBuiltInDataset(taskType),
  };
}

export function validateJobName(jobName: string): string | null {
  if (!jobName) return 'Enter an evaluation name.';
  return JOB_NAME_PATTERN.test(jobName) ? null : JOB_NAME_CONSTRAINT;
}

function validateCustomDatasetName(name: string): string | null {
  if (!name) return 'Enter a dataset name.';
  if (name.length > MAX_DATASET_NAME_LENGTH || !DATASET_NAME_PATTERN.test(name)) {
    return DATASET_NAME_CONSTRAINT;
  }
  return null;
}

function validateDatasetUri(uri: string): string | null {
  if (!uri) return 'Enter the S3 URI of your prompt dataset.';
  if (!isS3Uri(uri) || !uri.endsWith(JSONL_SUFFIX)) {
    return 'Enter the S3 URI of a .jsonl file, such as s3://bucket/prompts.jsonl.';
  }
  return null;
}

export function validateEvaluationForm(values: EvaluationFormValues): EvaluationFormErrors {
  const custom = values.datasetSource === 'custom';
  return {
    jobName: validateJobName(values.jobName),
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH
        ? 'The description can have up to 200 characters.'
        : null,
    model: values.model ? null : 'Select a model.',
    metricNames: values.metricNames.length === 0 ? 'Choose at least one metric.' : null,
    customDatasetName: custom ? validateCustomDatasetName(values.customDatasetName) : null,
    customDatasetS3Uri: custom ? validateDatasetUri(values.customDatasetS3Uri) : null,
    outputS3Uri: !values.outputS3Uri
      ? 'Enter the S3 URI for the evaluation results.'
      : isS3Uri(values.outputS3Uri)
        ? null
        : 'Enter an S3 URI such as s3://bucket/results/.',
    serviceRole: serviceRoleError(values.serviceRole),
  };
}

export function hasEvaluationFormErrors(errors: EvaluationFormErrors): boolean {
  return Object.values(errors).some((error) => error !== null);
}

export function toEvaluationJobInput(
  values: EvaluationFormValues,
  roleArn: string,
): CreateEvaluationJobInput {
  const custom = values.datasetSource === 'custom';
  return {
    jobName: values.jobName,
    description: values.description.trim() || undefined,
    modelIdentifier: values.model?.invocationId ?? '',
    taskType: values.taskType,
    datasetName: custom ? values.customDatasetName : values.builtInDataset,
    datasetS3Uri: custom ? values.customDatasetS3Uri : undefined,
    metricNames: values.metricNames,
    outputS3Uri: values.outputS3Uri,
    roleArn,
  };
}
