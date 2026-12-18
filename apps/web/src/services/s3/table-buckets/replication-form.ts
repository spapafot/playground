import type { ReplicationInput } from './table-buckets-types';

/** S3 Tables allows up to five destinations in its one replication rule. */
export const MAX_REPLICATION_DESTINATIONS = 5;

const ROLE_ARN_PATTERN = /^arn:[^:]+:iam::\d{12}:role\/.+$/;

export interface ReplicationErrors {
  roleArn?: string;
  destinations: (string | undefined)[];
  /** For a configuration without any destination. */
  list?: string;
}

export function replicationErrors(input: ReplicationInput): ReplicationErrors {
  return {
    roleArn: ROLE_ARN_PATTERN.test(input.roleArn.trim())
      ? undefined
      : 'Enter the ARN of an IAM role, such as arn:aws:iam::111122223333:role/name.',
    destinations: input.destinations.map(({ bucketArn }, position) => {
      if (!bucketArn) return 'Choose a destination table bucket.';
      const firstPosition = input.destinations.findIndex(
        (destination) => destination.bucketArn === bucketArn,
      );
      return firstPosition === position ? undefined : 'This table bucket is already a destination.';
    }),
    list: input.destinations.length === 0 ? 'Add at least one destination.' : undefined,
  };
}

export function hasReplicationErrors(errors: ReplicationErrors): boolean {
  return Boolean(errors.roleArn || errors.list || errors.destinations.some(Boolean));
}

/** The name at the end of a table bucket ARN. */
export function tableBucketName(arn: string): string {
  return arn.slice(arn.lastIndexOf('/') + 1);
}
