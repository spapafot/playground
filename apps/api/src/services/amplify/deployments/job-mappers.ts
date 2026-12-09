import type { Artifact, Job, JobSummary, Step } from '@aws-sdk/client-amplify';

export type JobStatusDto =
  | 'CREATED'
  | 'PENDING'
  | 'PROVISIONING'
  | 'RUNNING'
  | 'FAILED'
  | 'SUCCEED'
  | 'CANCELLING'
  | 'CANCELLED';

export type JobTypeDto = 'RELEASE' | 'RETRY' | 'MANUAL' | 'WEB_HOOK';

export type SourceUrlTypeDto = 'ZIP' | 'BUCKET_PREFIX';

export interface JobSummaryDto {
  /** "1", "2", ... per branch; the console names a job "Deployment <job id>". */
  jobId: string;
  jobArn: string;
  /** RELEASE for a Git build; null for the emulator's manual deployments (AWS says MANUAL). */
  jobType: JobTypeDto | null;
  status: JobStatusDto;
  startTime: string | null;
  endTime: string | null;
  commitId: string | null;
  commitMessage: string | null;
  commitTime: string | null;
  /** The S3 or http(s) source of a deployment; null for an uploaded zip and a Git build. */
  sourceUrl: string | null;
  sourceUrlType: SourceUrlTypeDto | null;
}

/**
 * One step of a job: DEPLOY and VERIFY for a deployment, BUILD for a Git build. The step's
 * pre-signed log, artifact and screenshot URLs are never sent: GET .../jobs/:jobId/log reads
 * the log on the server.
 */
export interface JobStepDto {
  stepName: string;
  status: JobStatusDto;
  startTime: string | null;
  endTime: string | null;
  /** Why the step failed, for example the emulator's "no build environment" reason. */
  statusReason: string | null;
  hasLog: boolean;
  hasArtifacts: boolean;
}

export interface JobDto extends JobSummaryDto {
  steps: JobStepDto[];
}

/** A step's log, split into lines; a step without a log has no lines. */
export interface JobLogStepDto {
  stepName: string;
  status: JobStatusDto;
  lines: string[];
}

export interface ArtifactDto {
  artifactId: string;
  fileName: string;
}

function isoOrNull(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function toJobSummaryDto(summary: Partial<JobSummary>): JobSummaryDto {
  return {
    jobId: summary.jobId ?? '',
    jobArn: summary.jobArn ?? '',
    jobType: summary.jobType ?? null,
    status: summary.status ?? 'PENDING',
    startTime: isoOrNull(summary.startTime),
    endTime: isoOrNull(summary.endTime),
    // Git builds on the emulator carry an empty commit ID and message
    commitId: summary.commitId || null,
    commitMessage: summary.commitMessage || null,
    commitTime: isoOrNull(summary.commitTime),
    sourceUrl: summary.sourceUrl || null,
    sourceUrlType: summary.sourceUrlType ?? null,
  };
}

export function toJobStepDto(step: Partial<Step>): JobStepDto {
  return {
    stepName: step.stepName ?? '',
    status: step.status ?? 'PENDING',
    startTime: isoOrNull(step.startTime),
    endTime: isoOrNull(step.endTime),
    statusReason: step.statusReason || null,
    hasLog: Boolean(step.logUrl),
    hasArtifacts: Boolean(step.artifactsUrl),
  };
}

export function toJobDto(job: Partial<Job>): JobDto {
  return {
    ...toJobSummaryDto(job.summary ?? {}),
    steps: (job.steps ?? []).map(toJobStepDto),
  };
}

export function toArtifactDto(artifact: Partial<Artifact>): ArtifactDto {
  return {
    artifactId: artifact.artifactId ?? '',
    fileName: artifact.artifactFileName ?? '',
  };
}
