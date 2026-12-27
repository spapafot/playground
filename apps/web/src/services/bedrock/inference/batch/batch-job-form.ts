import { serviceRoleError, type ServiceRoleChoice } from '../../../../components/service-role';
import { isS3Uri } from '../../components/s3-location';
import type { ModelSelection } from '../../components/model-selection';
import type { CreateBatchInferenceJobInput, ModelInvocationType } from '../inference-types';

export const MAX_JOB_NAME_LENGTH = 63;
export const MIN_TIMEOUT_HOURS = 24;
export const MAX_TIMEOUT_HOURS = 168;
// Bedrock's pattern for batch inference job names
const JOB_NAME_PATTERN = /^[a-zA-Z0-9]{1,63}(-*[a-zA-Z0-9+\-.]){0,63}$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const JSONL_SUFFIX = '.jsonl';

export const JOB_NAME_CONSTRAINT =
  'Up to 63 letters, numbers, hyphens, plus signs and periods. Start with a letter or number.';
export const INPUT_CONSTRAINT = 'Enter the S3 URI of a .jsonl file.';
export const TIMEOUT_CONSTRAINT =
  'The number of hours after which the job times out, from 24 to 168. Leave empty for the default.';

export interface BatchJobFormValues {
  jobName: string;
  model: ModelSelection | null;
  invocationType: ModelInvocationType;
  timeoutHours: string;
  inputS3Uri: string;
  outputS3Uri: string;
  serviceRole: ServiceRoleChoice;
}

export interface BatchJobFormErrors {
  jobName: string | null;
  model: string | null;
  timeoutHours: string | null;
  inputS3Uri: string | null;
  outputS3Uri: string | null;
  serviceRole: string | null;
}

export function validateJobName(jobName: string): string | null {
  if (!jobName) return 'Enter a job name.';
  if (jobName.length > MAX_JOB_NAME_LENGTH || !JOB_NAME_PATTERN.test(jobName)) {
    return JOB_NAME_CONSTRAINT;
  }
  return null;
}

export function validateTimeout(timeoutHours: string): string | null {
  const text = timeoutHours.trim();
  if (!text) return null;
  const hours = Number(text);
  if (!WHOLE_NUMBER_PATTERN.test(text) || hours < MIN_TIMEOUT_HOURS || hours > MAX_TIMEOUT_HOURS) {
    return 'Enter a whole number of hours from 24 to 168.';
  }
  return null;
}

/** The emulator reads a .jsonl object only: a folder or bucket fails the job (see the spec). */
export function validateInputUri(uri: string): string | null {
  if (!uri) return 'Enter the S3 location of the input data.';
  if (!isS3Uri(uri)) return 'Enter an S3 URI such as s3://bucket/input/records.jsonl.';
  if (!uri.endsWith(JSONL_SUFFIX)) {
    return 'Enter the S3 URI of a .jsonl file: the emulator does not read folders.';
  }
  return null;
}

export function validateOutputUri(uri: string): string | null {
  if (!uri) return 'Enter the S3 location for the output data.';
  return isS3Uri(uri) ? null : 'Enter an S3 URI such as s3://bucket/output/.';
}

export function validateBatchJobForm(values: BatchJobFormValues): BatchJobFormErrors {
  return {
    jobName: validateJobName(values.jobName),
    model: values.model ? null : 'Select a model.',
    timeoutHours: validateTimeout(values.timeoutHours),
    inputS3Uri: validateInputUri(values.inputS3Uri),
    outputS3Uri: validateOutputUri(values.outputS3Uri),
    serviceRole: serviceRoleError(values.serviceRole),
  };
}

export function parseTimeout(timeoutHours: string): number | undefined {
  const text = timeoutHours.trim();
  return text ? Number(text) : undefined;
}

/** Call it on a form without errors. */
export function toBatchJobInput(
  values: BatchJobFormValues,
  roleArn: string,
): CreateBatchInferenceJobInput {
  return {
    jobName: values.jobName,
    modelId: values.model?.invocationId ?? '',
    invocationType: values.invocationType,
    inputS3Uri: values.inputS3Uri,
    outputS3Uri: values.outputS3Uri,
    roleArn,
    timeoutHours: parseTimeout(values.timeoutHours),
  };
}
