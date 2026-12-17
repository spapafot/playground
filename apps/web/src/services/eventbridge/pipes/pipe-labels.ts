import type { PipeSourceKind, StreamStartingPosition } from './pipe-types';

export const PIPE_SOURCE_LABELS: Record<PipeSourceKind, string> = {
  sqs: 'SQS queue',
  kinesis: 'Kinesis data stream',
  dynamodb: 'DynamoDB stream',
  other: 'Other',
};

export const STARTING_POSITION_LABELS: Record<StreamStartingPosition, string> = {
  LATEST: 'Latest',
  TRIM_HORIZON: 'Trim horizon',
  AT_TIMESTAMP: 'At timestamp',
};
