import {
  toEnvironmentMap,
  toEnvironmentRows,
  validateEnvironment,
  type EnvironmentRow,
} from '../components/EnvironmentEditor';
import type { ExecutionRoleInput } from '../lambda-types';
import type {
  CreateImageInput,
  ImageSettings,
  MicrovmImageVersion,
  UpdateImageInput,
} from './microvms-api';

const NAME_PATTERN = /^[a-zA-Z0-9-_]{1,64}$/;
const S3_OBJECT_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]\/.+$/;
const ROLE_ARN_PATTERN = /^arn:aws:iam::\d{12}:role\/.+$/;
const MAX_MEMORY_MIB = 32_768;

/** The settings of one image version. */
export interface ImageSettingsDraft {
  description: string;
  baseImageArn: string;
  /** Empty builds on the latest version of the base image. */
  baseImageVersion: string;
  codeUri: string;
  environment: EnvironmentRow[];
  networkConnectorArn: string;
  minimumMemoryInMiB: string;
  allOsCapabilities: boolean;
  usesKmsKey: boolean;
  kmsKeyArn: string;
  roleArn: string;
}

export interface ImageDraft extends ImageSettingsDraft {
  name: string;
  usesExistingRole: boolean;
}

export interface ImageErrors {
  name?: string;
  baseImageArn?: string;
  codeUri?: string;
  environment?: string;
  minimumMemoryInMiB?: string;
  kmsKeyArn?: string;
  roleArn?: string;
}

export const NEW_IMAGE: ImageDraft = {
  name: '',
  description: '',
  baseImageArn: '',
  baseImageVersion: '',
  codeUri: '',
  environment: [],
  networkConnectorArn: '',
  minimumMemoryInMiB: '',
  allOsCapabilities: false,
  usesKmsKey: false,
  kmsKeyArn: '',
  usesExistingRole: false,
  roleArn: '',
};

/** An update starts from the settings of the newest version. */
export function toSettingsDraft(version: MicrovmImageVersion): ImageSettingsDraft {
  return {
    description: version.description ?? '',
    baseImageArn: version.baseImageArn ?? '',
    baseImageVersion: version.baseImageVersion ?? '',
    codeUri: version.codeUri ?? '',
    environment: toEnvironmentRows(version.environment),
    networkConnectorArn: version.networkConnectorArn ?? '',
    minimumMemoryInMiB:
      version.minimumMemoryInMiB === null ? '' : String(version.minimumMemoryInMiB),
    allOsCapabilities: version.allOsCapabilities,
    usesKmsKey: version.kmsKeyArn !== null,
    kmsKeyArn: version.kmsKeyArn ?? '',
    roleArn: version.buildRoleArn ?? '',
  };
}

function validateMemory(text: string): string | undefined {
  if (text.trim() === '') return undefined;
  const memory = Number(text);
  return Number.isInteger(memory) && memory >= 1 && memory <= MAX_MEMORY_MIB
    ? undefined
    : `Enter a whole number of MiB up to ${MAX_MEMORY_MIB}.`;
}

export function validateSettings(draft: ImageSettingsDraft, needsRole: boolean): ImageErrors {
  return {
    baseImageArn: draft.baseImageArn ? undefined : 'Choose a base image.',
    codeUri: S3_OBJECT_URI_PATTERN.test(draft.codeUri)
      ? undefined
      : 'Enter the S3 URI of a .zip file, for example s3://my-bucket/app.zip.',
    environment: validateEnvironment(draft.environment),
    minimumMemoryInMiB: validateMemory(draft.minimumMemoryInMiB),
    kmsKeyArn: draft.usesKmsKey && !draft.kmsKeyArn.trim() ? 'Choose a key.' : undefined,
    roleArn: needsRole && !ROLE_ARN_PATTERN.test(draft.roleArn) ? 'Choose a role.' : undefined,
  };
}

export function validateImage(draft: ImageDraft): ImageErrors {
  return {
    ...validateSettings(draft, draft.usesExistingRole),
    name: NAME_PATTERN.test(draft.name)
      ? undefined
      : 'Enter up to 64 letters, numbers, hyphens and underscores.',
  };
}

export function hasErrors(errors: object): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

function toImageSettings(draft: ImageSettingsDraft): ImageSettings {
  return {
    description: draft.description.trim() || undefined,
    baseImageArn: draft.baseImageArn,
    baseImageVersion: draft.baseImageVersion || undefined,
    codeUri: draft.codeUri,
    environment: toEnvironmentMap(draft.environment),
    networkConnectorArn: draft.networkConnectorArn || undefined,
    minimumMemoryInMiB: draft.minimumMemoryInMiB.trim()
      ? Number(draft.minimumMemoryInMiB)
      : undefined,
    allOsCapabilities: draft.allOsCapabilities,
    kmsKeyArn: draft.usesKmsKey ? draft.kmsKeyArn.trim() : undefined,
  };
}

export function toCreateImageInput(
  draft: ImageDraft,
  tags: Record<string, string>,
): CreateImageInput {
  const buildRole: ExecutionRoleInput = draft.usesExistingRole
    ? { type: 'existing', roleArn: draft.roleArn }
    : { type: 'create' };
  return { ...toImageSettings(draft), name: draft.name, buildRole, tags };
}

export function toUpdateImageInput(draft: ImageSettingsDraft): Omit<UpdateImageInput, 'loaded'> {
  return { ...toImageSettings(draft), buildRoleArn: draft.roleArn };
}
