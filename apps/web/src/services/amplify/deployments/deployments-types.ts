/** The API's job DTOs (apps/api/src/services/amplify/deployments/job-mappers.ts). */
export type JobStatus =
  | 'CREATED'
  | 'PENDING'
  | 'PROVISIONING'
  | 'RUNNING'
  | 'FAILED'
  | 'SUCCEED'
  | 'CANCELLING'
  | 'CANCELLED';

export type JobType = 'RELEASE' | 'RETRY' | 'MANUAL' | 'WEB_HOOK';

export type SourceUrlType = 'ZIP' | 'BUCKET_PREFIX';

export interface JobSummary {
  /** "1", "2", ... per branch; the console names a job "Deployment <job id>". */
  jobId: string;
  jobArn: string;
  /** RELEASE for a Git build; null for the emulator's manual deployments. */
  jobType: JobType | null;
  status: JobStatus;
  startTime: string | null;
  endTime: string | null;
  commitId: string | null;
  commitMessage: string | null;
  commitTime: string | null;
  sourceUrl: string | null;
  sourceUrlType: SourceUrlType | null;
}

/** A job step. Its log and artifact URLs stay on the server: hasLog says whether there is one. */
export interface JobStep {
  stepName: string;
  status: JobStatus;
  startTime: string | null;
  endTime: string | null;
  statusReason: string | null;
  hasLog: boolean;
  hasArtifacts: boolean;
}

export interface Job extends JobSummary {
  steps: JobStep[];
}

export interface JobLogStep {
  stepName: string;
  status: JobStatus;
  lines: string[];
}

export interface Artifact {
  artifactId: string;
  fileName: string;
}

/** What a deployment reads: an uploaded zip, or an S3 location or URL the emulator fetches. */
export type DeploymentSource =
  { kind: 'zip'; file: Blob } | { kind: 'url'; sourceUrl: string; sourceUrlType: SourceUrlType };
