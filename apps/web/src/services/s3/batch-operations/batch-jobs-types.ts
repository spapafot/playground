import type { TagMap } from '../s3-types';

export type BatchJobStatus =
  | 'New'
  | 'Preparing'
  | 'Suspended'
  | 'Ready'
  | 'Active'
  | 'Pausing'
  | 'Paused'
  | 'Cancelling'
  | 'Cancelled'
  | 'Completing'
  | 'Complete'
  | 'Failing'
  | 'Failed';

export interface BatchJobSummary {
  id: string;
  description: string | null;
  /** The S3 Control operation, for example "S3PutObjectCopy". */
  operation: string;
  status: BatchJobStatus;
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

export interface BatchJobDetail extends BatchJobSummary {
  arn: string;
  roleArn: string | null;
  /** The job was created and runs only after "Run job". */
  isAwaitingConfirmation: boolean;
  failureReasons: { code: string; reason: string }[];
  operationSettings: [label: string, value: string][];
  manifest: BatchJobManifest | null;
  report: {
    isEnabled: boolean;
    bucket: string | null;
    prefix: string | null;
    scope: ReportScope | null;
  };
  tags: TagMap;
}

export type ReportScope = 'AllTasks' | 'FailedTasksOnly';

export type BatchOperationInput =
  | { type: 'copy'; bucket: string; prefix?: string; storageClass?: string }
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
      outputBucket?: string;
    };

export interface CreateBatchJobInput {
  description?: string;
  priority: number;
  roleArn: string;
  operation: BatchOperationInput;
  manifest: BatchManifestInput;
  report?: { bucket: string; prefix?: string; scope: ReportScope };
  tags?: TagMap;
}
