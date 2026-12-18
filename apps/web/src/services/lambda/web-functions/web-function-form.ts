import type { ExecutionRoleInput } from '../lambda-types';
import type {
  AutoDeploymentMode,
  CreateRevisionInput,
  CreateWebFunctionInput,
  RevisionSettings,
  WebAuthType,
  WebRevisionDetail,
} from './web-functions-api';

const NAME_PATTERN = /^[a-zA-Z0-9-_]{1,64}$/;
const S3_OBJECT_URI_PATTERN = /^s3:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])\/(.+)$/;
const ENVIRONMENT_KEY_PATTERN = /^[a-zA-Z]\w*$/;
const ROLE_ARN_PATTERN = /^arn:aws:iam::\d{12}:role\/.+$/;
const MAX_TIMEOUT_SECONDS = 900;
export const DEFAULT_TIMEOUT_SECONDS = 30;

export interface EnvironmentRow {
  key: string;
  value: string;
}

/** The fields every revision has: code, runtime and service settings. */
export interface RevisionDraft {
  description: string;
  s3Uri: string;
  runtime: string;
  timeoutSeconds: string;
  environment: EnvironmentRow[];
  networkConnectorArn: string;
}

export interface RevisionErrors {
  s3Uri?: string;
  timeoutSeconds?: string;
  environment?: string;
}

export interface WebFunctionDraft extends RevisionDraft {
  functionName: string;
  usesExistingRole: boolean;
  roleArn: string;
  createsEndpoint: boolean;
  endpointName: string;
  authType: WebAuthType;
  autoDeploymentMode: AutoDeploymentMode;
}

export interface WebFunctionErrors extends RevisionErrors {
  functionName?: string;
  roleArn?: string;
  endpointName?: string;
}

export const NEW_REVISION: RevisionDraft = {
  description: '',
  s3Uri: '',
  runtime: 'nodejs24.x',
  timeoutSeconds: String(DEFAULT_TIMEOUT_SECONDS),
  environment: [],
  networkConnectorArn: '',
};

export const NEW_WEB_FUNCTION: WebFunctionDraft = {
  ...NEW_REVISION,
  functionName: '',
  usesExistingRole: false,
  roleArn: '',
  createsEndpoint: true,
  endpointName: 'live',
  authType: 'ApplicationManaged',
  autoDeploymentMode: 'LatestRevision',
};

/** A new revision starts from the settings of the latest one. */
export function toRevisionDraft(revision: WebRevisionDetail): RevisionDraft {
  return {
    description: '',
    s3Uri: revision.s3Bucket && revision.s3Key ? `s3://${revision.s3Bucket}/${revision.s3Key}` : '',
    runtime: revision.runtime ?? NEW_REVISION.runtime,
    timeoutSeconds: String(revision.timeoutSeconds ?? DEFAULT_TIMEOUT_SECONDS),
    environment: Object.entries(revision.environment).map(([key, value]) => ({ key, value })),
    networkConnectorArn: revision.networkConnectorArn ?? '',
  };
}

function validateEnvironment(rows: EnvironmentRow[]): string | undefined {
  const keys = rows.map((row) => row.key);
  if (keys.some((key) => !ENVIRONMENT_KEY_PATTERN.test(key))) {
    return 'Keys start with a letter and use letters, numbers and underscores.';
  }
  return new Set(keys).size === keys.length ? undefined : 'Every key must be unique.';
}

export function validateRevision(draft: RevisionDraft): RevisionErrors {
  const timeout = Number(draft.timeoutSeconds);
  return {
    s3Uri: S3_OBJECT_URI_PATTERN.test(draft.s3Uri)
      ? undefined
      : 'Enter the S3 URI of a .zip file, for example s3://my-bucket/app.zip.',
    timeoutSeconds:
      Number.isInteger(timeout) && timeout >= 1 && timeout <= MAX_TIMEOUT_SECONDS
        ? undefined
        : `Enter a whole number of seconds from 1 to ${MAX_TIMEOUT_SECONDS}.`,
    environment: validateEnvironment(draft.environment),
  };
}

export function validateWebFunction(draft: WebFunctionDraft): WebFunctionErrors {
  return {
    ...validateRevision(draft),
    functionName: NAME_PATTERN.test(draft.functionName)
      ? undefined
      : 'Enter up to 64 letters, numbers, hyphens and underscores.',
    roleArn:
      draft.usesExistingRole && !ROLE_ARN_PATTERN.test(draft.roleArn)
        ? 'Choose a role.'
        : undefined,
    endpointName:
      draft.createsEndpoint && !NAME_PATTERN.test(draft.endpointName)
        ? 'Enter up to 64 letters, numbers, hyphens and underscores.'
        : undefined,
  };
}

export function hasErrors(errors: object): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

function toRevisionSettings(draft: RevisionDraft): RevisionSettings {
  const [, s3Bucket = '', s3Key = ''] = S3_OBJECT_URI_PATTERN.exec(draft.s3Uri) ?? [];
  return {
    description: draft.description.trim() || undefined,
    s3Bucket,
    s3Key,
    runtime: draft.runtime,
    timeoutSeconds: Number(draft.timeoutSeconds),
    environment: Object.fromEntries(draft.environment.map((row) => [row.key, row.value])),
    networkConnectorArn: draft.networkConnectorArn || undefined,
  };
}

export function toCreateWebFunctionInput(
  draft: WebFunctionDraft,
  tags: Record<string, string>,
): CreateWebFunctionInput {
  const executionRole: ExecutionRoleInput = draft.usesExistingRole
    ? { type: 'existing', roleArn: draft.roleArn }
    : { type: 'create' };
  return {
    ...toRevisionSettings(draft),
    functionName: draft.functionName,
    executionRole,
    endpoint: draft.createsEndpoint
      ? {
          name: draft.endpointName,
          authType: draft.authType,
          autoDeploymentMode: draft.autoDeploymentMode,
        }
      : null,
    tags,
  };
}

export function toCreateRevisionInput(
  draft: RevisionDraft,
  executionRoleArn: string,
): CreateRevisionInput {
  return { ...toRevisionSettings(draft), executionRoleArn };
}
