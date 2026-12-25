import { toTagMap, validateTags, type TagDraft } from '../../../../../utils/tags';
import { isKmsKeyArn } from '../../../components/kms-key-arn';
import { isS3Uri } from '../../../components/s3-location';
import { serviceRoleError, type ServiceRoleChoice } from '../../../components/service-role';
import type { CreateEvaluationJobInput } from '../../build-assess-types';

const JOB_NAME_PATTERN = /^[a-z0-9](-*[a-z0-9])*$/;
const MAX_JOB_NAME_LENGTH = 50;
const SOURCE_NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,255}$/;
const MAX_DATASET_NAME_LENGTH = 63;
const JSONL_SUFFIX = '.jsonl';
const ROLE_NAME_PREFIX = 'Amazon-Bedrock-IAM-Role-';

export const JOB_NAME_CONSTRAINT =
  'Valid characters are a-z (lowercase), 0-9, and - (hyphen). The name can have up to 50 characters.';

/** What the three create forms of evaluations have in common. */
export interface CommonEvaluationValues {
  jobName: string;
  description: string;
  tags: TagDraft[];
  outputS3Uri: string;
  usesCustomKey: boolean;
  kmsKeyArn: string;
  serviceRole: ServiceRoleChoice;
  /** Kept so that the field offers it again after another choice. */
  suggestedRoleName: string;
}

export interface CommonEvaluationErrors {
  jobName?: string;
  description?: string;
  tags: (string | null)[];
  outputS3Uri?: string;
  kmsKeyArn?: string;
  serviceRole?: string;
}

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** "20261224" and "193346" of a moment in UTC, for the names that the console suggests. */
function timestampParts(now: Date): [string, string] {
  return [
    `${now.getUTCFullYear()}${padTwoDigits(now.getUTCMonth() + 1)}${padTwoDigits(now.getUTCDate())}`,
    [now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds()].map(padTwoDigits).join(''),
  ];
}

/** The values the console starts with: a suggested job name and a suggested new role. */
export function initialCommonValues(jobNamePrefix: string, now: Date): CommonEvaluationValues {
  const [date, time] = timestampParts(now);
  const suggestedRoleName = `${ROLE_NAME_PREFIX}${date}T${time}`;
  return {
    jobName: `${jobNamePrefix}-${date}${time}`,
    description: '',
    tags: [],
    outputS3Uri: '',
    usesCustomKey: false,
    kmsKeyArn: '',
    serviceRole: { mode: 'new', roleName: suggestedRoleName },
    suggestedRoleName,
  };
}

function jobNameError(jobName: string): string | undefined {
  if (!jobName) return 'Enter an evaluation name.';
  const isValid = jobName.length <= MAX_JOB_NAME_LENGTH && JOB_NAME_PATTERN.test(jobName);
  return isValid ? undefined : `${JOB_NAME_CONSTRAINT} Start and end with a letter or number.`;
}

function outputUriError(uri: string): string | undefined {
  if (!uri) return 'Enter the S3 URI for the evaluation results.';
  return isS3Uri(uri) ? undefined : 'Enter an S3 URI such as s3://bucket/results/.';
}

export function datasetUriError(uri: string): string | undefined {
  if (!uri) return 'Enter the S3 URI of your prompt dataset.';
  return isS3Uri(uri) && uri.endsWith(JSONL_SUFFIX)
    ? undefined
    : 'Enter the S3 URI of a .jsonl file, such as s3://bucket/prompts.jsonl.';
}

export function sourceNameError(name: string): string | undefined {
  if (!name) return 'Enter a source name.';
  return SOURCE_NAME_PATTERN.test(name)
    ? undefined
    : 'Start with a letter or number and use letters, numbers, hyphens, underscores and periods.';
}

export function validateCommonValues(
  values: CommonEvaluationValues,
  maxDescriptionLength: number,
): CommonEvaluationErrors {
  return {
    jobName: jobNameError(values.jobName),
    description:
      values.description.length > maxDescriptionLength
        ? `The description can have up to ${maxDescriptionLength} characters.`
        : undefined,
    tags: validateTags(values.tags),
    outputS3Uri: outputUriError(values.outputS3Uri),
    kmsKeyArn:
      values.usesCustomKey && !isKmsKeyArn(values.kmsKeyArn)
        ? 'Choose a key or enter its ARN.'
        : undefined,
    serviceRole: serviceRoleError(values.serviceRole) ?? undefined,
  };
}

/** Whether any message is set in the errors of a form, also inside its lists. */
export function hasErrors(errors: unknown): boolean {
  if (typeof errors === 'string') return true;
  if (typeof errors !== 'object' || errors === null) return false;
  return Object.values(errors).some(hasErrors);
}

type CommonInput = Pick<
  CreateEvaluationJobInput,
  'jobName' | 'description' | 'outputS3Uri' | 'kmsKeyArn' | 'roleArn' | 'tags'
>;

export function toCommonInput(values: CommonEvaluationValues, roleArn: string): CommonInput {
  return {
    jobName: values.jobName,
    description: values.description.trim() || undefined,
    outputS3Uri: values.outputS3Uri,
    kmsKeyArn: values.usesCustomKey ? values.kmsKeyArn.trim() : undefined,
    roleArn,
    tags: values.tags.length > 0 ? toTagMap(values.tags) : undefined,
  };
}

/**
 * Bedrock wants a name for a dataset of your own, for which the console has no field: the name of
 * its file, as far as Bedrock takes it. `usedNames` keeps two files with one name apart, since the
 * name is also a folder of the results.
 */
export function datasetNameOf(uri: string, usedNames: readonly string[] = []): string {
  const fileName = uri.slice(uri.lastIndexOf('/') + 1, -JSONL_SUFFIX.length);
  const name = fileName.replace(/[^0-9a-zA-Z-_.]/g, '-').slice(0, MAX_DATASET_NAME_LENGTH - 2);
  let candidate = name || 'dataset';
  for (let count = 2; usedNames.includes(candidate); count += 1) candidate = `${name}-${count}`;
  return candidate;
}
