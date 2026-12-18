import type { JobStatus, S3StorageClass } from '@aws-sdk/client-s3-control';
import type { TagMap } from '../shared/s3-area-common.js';

export interface BatchJobSummary {
  id: string;
  description: string | null;
  /** The S3 Control operation, for example "S3PutObjectCopy". */
  operation: string;
  status: JobStatus;
  priority: number;
  creationTime: string | null;
  terminationDate: string | null;
  totalTasks: number;
  succeededTasks: number;
  failedTasks: number;
}

export type BatchJobManifest =
  | { source: 'object'; format: string; fields: string[]; objectArn: string; etag: string }
  | { source: 'generated'; bucket: string; filters: string[]; savedTo: string | null };

/** One setting of the operation, ready to show: ["Destination bucket", "reports"]. */
export type OperationSetting = [label: string, value: string];

export interface BatchJobDetail extends BatchJobSummary {
  arn: string;
  roleArn: string | null;
  isAwaitingConfirmation: boolean;
  failureReasons: { code: string; reason: string }[];
  operationSettings: OperationSetting[];
  manifest: BatchJobManifest | null;
  report: {
    isEnabled: boolean;
    bucket: string | null;
    prefix: string | null;
    scope: 'AllTasks' | 'FailedTasksOnly' | null;
  };
  tags: TagMap;
}

/** The four operations the emulator runs. It accepts the others and then fails the job. */
export type BatchOperationInput =
  | { type: 'copy'; bucket: string; prefix?: string; storageClass?: S3StorageClass }
  | { type: 'invokeLambda'; functionArn: string }
  | { type: 'replaceTags'; tags: TagMap }
  | { type: 'deleteTags' };

export type BatchManifestInput =
  | { source: 'csv'; bucket: string; key: string; hasVersionIds: boolean }
  | {
      source: 'generated';
      bucket: string;
      prefix?: string;
      suffix?: string;
      substring?: string;
      createdAfter?: string;
      createdBefore?: string;
      /** Bucket that keeps the generated object list. Not kept when left out. */
      outputBucket?: string;
    };

export interface CreateBatchJobInput {
  description?: string;
  priority: number;
  roleArn: string;
  operation: BatchOperationInput;
  manifest: BatchManifestInput;
  report?: { bucket: string; prefix?: string; scope: 'AllTasks' | 'FailedTasksOnly' };
  tags?: TagMap;
}
