import type { FoundationModel } from '../../bedrock-types';
import type { ModelSelection } from '../../components/model-selection';
import { isS3Uri } from '../../components/s3-location';
import { serviceRoleError, type ServiceRoleChoice } from '../../components/service-role';
import type { CreateFineTuningJobInput } from '../customization-types';

const MAX_NAME_LENGTH = 63;
// Bedrock's patterns for customization job names and custom model names
const JOB_NAME_PATTERN = /^[a-zA-Z0-9](-*[a-zA-Z0-9+\-.])*$/;
const MODEL_NAME_PATTERN = /^([0-9a-zA-Z][_-]?)+$/;
const WHOLE_NUMBER_PATTERN = /^[1-9]\d*$/;
const DECIMAL_PATTERN = /^(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;

export const JOB_NAME_CONSTRAINT =
  'Up to 63 letters, numbers, hyphens, plus signs and periods. Start with a letter or number.';
const JOB_NAME_ERROR =
  'Use up to 63 letters, numbers, hyphens, plus signs and periods, starting with a letter or number.';
const MODEL_NAME_ERROR =
  'Use up to 63 letters, numbers, hyphens and underscores, starting with a letter or number, one separator at a time.';
export const MODEL_NAME_CONSTRAINT =
  'Up to 63 letters, numbers, hyphens and underscores. Start with a letter or number; use one hyphen or underscore at a time.';

export interface FineTuningFormValues {
  model: ModelSelection | null;
  customModelName: string;
  jobName: string;
  trainingDataS3Uri: string;
  validationDataS3Uri: string;
  epochCount: string;
  batchSize: string;
  learningRate: string;
  outputDataS3Uri: string;
  serviceRole: ServiceRoleChoice;
}

export type FineTuningFormErrors = Record<keyof FineTuningFormValues, string | null>;

/** The models the emulator fine-tunes: their catalog entry lists FINE_TUNING. */
export function supportsFineTuning(model: FoundationModel): boolean {
  return model.customizationsSupported.includes('FINE_TUNING');
}

export function validateJobName(jobName: string): string | null {
  if (!jobName) return 'Enter a job name.';
  if (jobName.length > MAX_NAME_LENGTH || !JOB_NAME_PATTERN.test(jobName)) return JOB_NAME_ERROR;
  return null;
}

export function validateCustomModelName(name: string): string | null {
  if (!name) return 'Enter a model name.';
  if (name.length > MAX_NAME_LENGTH || !MODEL_NAME_PATTERN.test(name)) return MODEL_NAME_ERROR;
  return null;
}

function validateRequiredUri(uri: string, missing: string): string | null {
  if (!uri) return missing;
  return isS3Uri(uri) ? null : 'Enter an S3 URI such as s3://bucket/path/.';
}

function validateOptionalUri(uri: string): string | null {
  if (!uri) return null;
  return isS3Uri(uri) ? null : 'Enter an S3 URI such as s3://bucket/path/.';
}

function validateWholeNumber(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  return WHOLE_NUMBER_PATTERN.test(text) ? null : 'Enter a whole number from 1.';
}

function validateLearningRate(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  if (!DECIMAL_PATTERN.test(text) || Number(text) <= 0) {
    return 'Enter a positive number such as 0.00001.';
  }
  return null;
}

export function validateFineTuningForm(values: FineTuningFormValues): FineTuningFormErrors {
  return {
    model: values.model ? null : 'Select a source model.',
    customModelName: validateCustomModelName(values.customModelName),
    jobName: validateJobName(values.jobName),
    trainingDataS3Uri: validateRequiredUri(
      values.trainingDataS3Uri,
      'Enter the S3 location of the training data.',
    ),
    validationDataS3Uri: validateOptionalUri(values.validationDataS3Uri),
    epochCount: validateWholeNumber(values.epochCount),
    batchSize: validateWholeNumber(values.batchSize),
    learningRate: validateLearningRate(values.learningRate),
    outputDataS3Uri: validateRequiredUri(
      values.outputDataS3Uri,
      'Enter the S3 location for the output data.',
    ),
    serviceRole: serviceRoleError(values.serviceRole),
  };
}

export function hasFineTuningFormErrors(errors: FineTuningFormErrors): boolean {
  return Object.values(errors).some((error) => error !== null);
}

/** Only the hyperparameters that were filled in; the rest keep the model's defaults. */
export function toHyperParameters(values: FineTuningFormValues): Record<string, string> {
  const entries: [string, string][] = [
    ['epochCount', values.epochCount.trim()],
    ['batchSize', values.batchSize.trim()],
    ['learningRate', values.learningRate.trim()],
  ];
  return Object.fromEntries(entries.filter(([, value]) => value !== ''));
}

export function toCreateFineTuningJobInput(
  values: FineTuningFormValues,
  model: ModelSelection,
  roleArn: string,
): CreateFineTuningJobInput {
  return {
    jobName: values.jobName,
    customModelName: values.customModelName,
    baseModelIdentifier: model.model.modelId,
    roleArn,
    trainingDataS3Uri: values.trainingDataS3Uri,
    validationDataS3Uri: values.validationDataS3Uri || undefined,
    outputDataS3Uri: values.outputDataS3Uri,
    hyperParameters: toHyperParameters(values),
  };
}
