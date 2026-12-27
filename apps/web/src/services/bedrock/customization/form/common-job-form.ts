import {
  serviceRoleError,
  type ServiceRoleChoice,
  suggestRoleName,
} from '../../../../components/service-role';
import { isS3Uri } from '../../components/s3-location';
import {
  DEFAULT_KMS_KEY,
  type KmsKeyDraft,
  toKmsKeyArn,
  validateKmsKeyDraft,
} from '../../components/kms-key-draft';
import type { CommonJobInput } from '../customization-types';

const MAX_NAME_LENGTH = 63;
// Bedrock's patterns for customization job names and custom model names
const JOB_NAME_PATTERN = /^[a-zA-Z0-9](-*[a-zA-Z0-9+\-.])*$/;
const MODEL_NAME_PATTERN = /^([0-9a-zA-Z][_-]?)+$/;
const MAX_SUBNETS = 16;
const MAX_SECURITY_GROUPS = 5;
const ROLE_NAME_PREFIX = 'AmazonBedrockExecutionRoleForCustomization';
const SUFFIX_LENGTH = 8;
const S3_URI_ERROR = 'Enter an S3 URI such as s3://bucket/path/.';

// The console says "Cannot include hyphens (-)" below names that it fills in with hyphens
export const JOB_NAME_CONSTRAINT =
  'Up to 63 letters, numbers, hyphens, plus signs and periods. Start with a letter or number.';
export const MODEL_NAME_CONSTRAINT =
  'Up to 63 letters, numbers, hyphens and underscores. Start with a letter or number; use one hyphen or underscore at a time.';

export interface JobVpcDraft {
  /** Empty for "No VPC". */
  vpcId: string;
  subnetIds: string[];
  securityGroupIds: string[];
}

/** What the forms of a fine-tuning and a distillation job have in common. */
export interface CommonJobValues {
  jobName: string;
  customModelName: string;
  modelKey: KmsKeyDraft;
  outputDataS3Uri: string;
  vpc: JobVpcDraft;
  serviceRole: ServiceRoleChoice;
  /** Kept so that the field offers it again after another choice. */
  suggestedRoleName: string;
}

export interface CommonJobErrors {
  jobName?: string;
  customModelName?: string;
  kmsKeyArn?: string;
  outputDataS3Uri?: string;
  subnetIds?: string;
  securityGroupIds?: string;
  serviceRole?: string;
}

function suggestName(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, SUFFIX_LENGTH)}`;
}

/** Names as the console suggests them, for example "fine-tuning-job-1a2b3c4d". */
export function initialCommonJobValues(
  jobNamePrefix: string,
  modelNamePrefix: string,
): CommonJobValues {
  const suggestedRoleName = suggestRoleName(ROLE_NAME_PREFIX);
  return {
    jobName: suggestName(jobNamePrefix),
    customModelName: suggestName(modelNamePrefix),
    modelKey: DEFAULT_KMS_KEY,
    outputDataS3Uri: '',
    vpc: { vpcId: '', subnetIds: [], securityGroupIds: [] },
    serviceRole: { mode: 'new', roleName: suggestedRoleName },
    suggestedRoleName,
  };
}

function nameError(name: string, pattern: RegExp, missing: string, constraint: string) {
  if (!name) return missing;
  return name.length <= MAX_NAME_LENGTH && pattern.test(name) ? undefined : constraint;
}

export function validateJobName(jobName: string): string | undefined {
  return nameError(jobName, JOB_NAME_PATTERN, 'Enter a job name.', JOB_NAME_CONSTRAINT);
}

export function validateCustomModelName(name: string): string | undefined {
  return nameError(name, MODEL_NAME_PATTERN, 'Enter a model name.', MODEL_NAME_CONSTRAINT);
}

export function validateRequiredUri(uri: string, missing: string): string | undefined {
  return uri ? validateOptionalUri(uri) : missing;
}

export function validateOptionalUri(uri: string): string | undefined {
  return !uri || isS3Uri(uri) ? undefined : S3_URI_ERROR;
}

function countError(count: number, max: number, itemName: string): string | undefined {
  if (count === 0) return `Choose at least one ${itemName}.`;
  return count > max ? `Choose up to ${max} ${itemName}s.` : undefined;
}

export function validateCommonJobValues(values: CommonJobValues): CommonJobErrors {
  const { vpcId, subnetIds, securityGroupIds } = values.vpc;
  return {
    jobName: validateJobName(values.jobName),
    customModelName: validateCustomModelName(values.customModelName),
    kmsKeyArn: validateKmsKeyDraft(values.modelKey),
    outputDataS3Uri: validateRequiredUri(
      values.outputDataS3Uri,
      'Enter the S3 location for the output data.',
    ),
    // Bedrock needs both once there is a VPC
    ...(vpcId && {
      subnetIds: countError(subnetIds.length, MAX_SUBNETS, 'subnet'),
      securityGroupIds: countError(securityGroupIds.length, MAX_SECURITY_GROUPS, 'security group'),
    }),
    serviceRole: serviceRoleError(values.serviceRole) ?? undefined,
  };
}

export function toCommonJobInput(values: CommonJobValues, roleArn: string): CommonJobInput {
  const { vpcId, subnetIds, securityGroupIds } = values.vpc;
  return {
    jobName: values.jobName,
    customModelName: values.customModelName,
    roleArn,
    outputDataS3Uri: values.outputDataS3Uri,
    kmsKeyArn: toKmsKeyArn(values.modelKey),
    vpc: vpcId ? { subnetIds, securityGroupIds } : undefined,
  };
}
