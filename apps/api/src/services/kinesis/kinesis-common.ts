import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { KinesisClient } from '@aws-sdk/client-kinesis';

/** Getters of the clients that the Kinesis console needs. */
export interface KinesisContext {
  kinesis: () => KinesisClient;
  /** For the graphs of a stream. */
  cloudwatch: () => CloudWatchClient;
}

export function isGone(error: unknown): boolean {
  return error instanceof Error && error.name === 'ResourceNotFoundException';
}
