import type { LogLevel } from '../components/logging-draft';
import type { TargetKind } from '../eventbridge-types';

export type PipeSourceKind = 'sqs' | 'kinesis' | 'dynamodb' | 'other';
export type StreamStartingPosition = 'LATEST' | 'TRIM_HORIZON' | 'AT_TIMESTAMP';

/** For example RUNNING, STOPPED, CREATING or CREATE_FAILED. */
export type PipeState = string;

export interface PipeSummary {
  name: string;
  arn: string;
  state: PipeState;
  stateReason: string | null;
  sourceArn: string;
  sourceKind: PipeSourceKind;
  enrichmentArn: string | null;
  targetArn: string;
  targetKind: TargetKind;
  createdAt: string | null;
  modifiedAt: string | null;
}

export interface PipeStreamSettings {
  startingPosition: StreamStartingPosition;
  startingAt: string | null;
  /** -1 means no limit, here and for the retries. */
  maximumRecordAgeInSeconds: number;
  maximumRetryAttempts: number;
  parallelizationFactor: number;
  splitsFailedBatches: boolean;
  deadLetterQueueArn: string | null;
}

export interface PipeDetail extends PipeSummary {
  description: string | null;
  roleArn: string;
  source: {
    batchSize: number | null;
    batchingWindowInSeconds: number;
    stream: PipeStreamSettings | null;
  };
  /** JSON texts of event patterns. A record passes when one of them matches. */
  filters: string[];
  enrichmentInputTemplate: string | null;
  target: {
    inputTemplate: string | null;
    waitsForResponse: boolean;
    sqsMessageGroupId: string | null;
    sqsMessageDeduplicationId: string | null;
    kinesisPartitionKey: string | null;
    event: { source: string | null; detailType: string | null };
  };
  logging: {
    level: LogLevel;
    includesExecutionData: boolean;
    logGroupName: string | null;
  } | null;
  kmsKeyArn: string | null;
  tags: Record<string, string>;
}

export interface PipeInput {
  description?: string;
  source: {
    /** Left out for a pipe that uses the batch size of its source. */
    batchSize?: number;
    batchingWindowInSeconds: number;
    stream?: Omit<PipeStreamSettings, 'startingAt' | 'deadLetterQueueArn'> & {
      startingAt?: string;
      deadLetterQueueArn?: string;
    };
  };
  filters: string[];
  enrichment?: { arn: string; inputTemplate?: string };
  target: {
    arn: string;
    inputTemplate?: string;
    waitsForResponse?: boolean;
    sqsMessageGroupId?: string;
    sqsMessageDeduplicationId?: string;
    kinesisPartitionKey?: string;
    event?: { source?: string; detailType?: string };
  };
  roleArn: string;
  /** Without a log group, the records keep going where they go now. */
  logging?: { level: LogLevel; includesExecutionData: boolean; logGroupName?: string };
  kmsKeyArn?: string;
}

export interface PipeEdit {
  input: PipeInput;
  /** The settings that the form was opened with: only the difference is saved. */
  loaded: PipeInput;
}

export interface CreatePipeInput extends PipeInput {
  name: string;
  state: 'RUNNING' | 'STOPPED';
  sourceArn: string;
  tags: Record<string, string>;
}
