import type { RunMicrovmInput } from './microvms-api';

const ROLE_ARN_PATTERN = /^arn:aws:iam::\d{12}:role\/.+$/;
/** A MicroVM lives at most eight hours. */
export const MAX_DURATION_SECONDS = 28_800;
const DEFAULT_IDLE_SECONDS = 300;
const DEFAULT_SUSPENDED_SECONDS = 3600;

export interface RunDraft {
  imageName: string;
  /** Empty runs the latest active version. */
  imageVersion: string;
  usesRole: boolean;
  roleArn: string;
  maximumDurationInSeconds: string;
  shellAccess: boolean;
  networkConnectorArn: string;
  suspendsWhenIdle: boolean;
  maxIdleDurationSeconds: string;
  suspendedDurationSeconds: string;
  autoResumeEnabled: boolean;
}

export interface RunErrors {
  imageName?: string;
  roleArn?: string;
  maximumDurationInSeconds?: string;
  maxIdleDurationSeconds?: string;
  suspendedDurationSeconds?: string;
}

export function newRunDraft(imageName: string): RunDraft {
  return {
    imageName,
    imageVersion: '',
    usesRole: false,
    roleArn: '',
    maximumDurationInSeconds: '',
    shellAccess: false,
    networkConnectorArn: '',
    suspendsWhenIdle: false,
    maxIdleDurationSeconds: String(DEFAULT_IDLE_SECONDS),
    suspendedDurationSeconds: String(DEFAULT_SUSPENDED_SECONDS),
    autoResumeEnabled: true,
  };
}

function validateSeconds(text: string, maximum?: number): string | undefined {
  const seconds = Number(text);
  const isValid = Number.isInteger(seconds) && seconds >= 1 && (!maximum || seconds <= maximum);
  if (isValid) return undefined;
  return maximum
    ? `Enter a whole number of seconds from 1 to ${maximum}.`
    : 'Enter a whole number of seconds.';
}

export function validateRun(draft: RunDraft): RunErrors {
  return {
    imageName: draft.imageName ? undefined : 'Choose an image.',
    roleArn: draft.usesRole && !ROLE_ARN_PATTERN.test(draft.roleArn) ? 'Choose a role.' : undefined,
    maximumDurationInSeconds:
      draft.maximumDurationInSeconds.trim() === ''
        ? undefined
        : validateSeconds(draft.maximumDurationInSeconds, MAX_DURATION_SECONDS),
    maxIdleDurationSeconds: draft.suspendsWhenIdle
      ? validateSeconds(draft.maxIdleDurationSeconds)
      : undefined,
    suspendedDurationSeconds: draft.suspendsWhenIdle
      ? validateSeconds(draft.suspendedDurationSeconds)
      : undefined,
  };
}

export function toRunInput(draft: RunDraft): RunMicrovmInput {
  return {
    imageName: draft.imageName,
    imageVersion: draft.imageVersion || undefined,
    executionRoleArn: draft.usesRole ? draft.roleArn : undefined,
    maximumDurationInSeconds: draft.maximumDurationInSeconds.trim()
      ? Number(draft.maximumDurationInSeconds)
      : undefined,
    idlePolicy: draft.suspendsWhenIdle
      ? {
          maxIdleDurationSeconds: Number(draft.maxIdleDurationSeconds),
          suspendedDurationSeconds: Number(draft.suspendedDurationSeconds),
          autoResumeEnabled: draft.autoResumeEnabled,
        }
      : undefined,
    shellAccess: draft.shellAccess,
    networkConnectorArn: draft.networkConnectorArn || undefined,
  };
}
