import {
  DeleteTableBucketReplicationCommand,
  DeleteTableReplicationCommand,
  GetTableBucketReplicationCommand,
  GetTableCommand,
  GetTableReplicationCommand,
  GetTableReplicationStatusCommand,
  PutTableBucketReplicationCommand,
  PutTableReplicationCommand,
  type ReplicationDestination,
  type TableBucketReplicationConfiguration,
} from '@aws-sdk/client-s3tables';
import { z } from 'zod';
import { nullWhenMissing, toIso } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import { isNotFoundException, tableBucketArn } from './table-buckets-service.js';
import type { TableId } from './tables-service.js';

// S3 Tables allows one rule with up to five destinations
const MAX_DESTINATIONS = 5;
const ROLE_ARN_PATTERN = /^arn:[^:]+:iam::\d{12}:role\/.+$/;
const TABLE_BUCKET_ARN_PATTERN = /^arn:[^:]+:s3tables:[^:]+:\d{12}:bucket\/[a-z0-9-]+$/;

export const replicationBodySchema = z.object({
  roleArn: z.string().regex(ROLE_ARN_PATTERN, 'Enter the ARN of an IAM role'),
  destinations: z
    .array(
      z.object({
        bucketArn: z.string().regex(TABLE_BUCKET_ARN_PATTERN, 'Enter the ARN of a table bucket'),
        publishMetrics: z.boolean(),
      }),
    )
    .min(1)
    .max(MAX_DESTINATIONS)
    .refine(
      (destinations) =>
        new Set(destinations.map((destination) => destination.bucketArn)).size ===
        destinations.length,
      { message: 'Each destination table bucket can be chosen once' },
    ),
});

export type ReplicationInput = z.infer<typeof replicationBodySchema>;

export interface ReplicationConfiguration extends ReplicationInput {
  /** Changes with every update; a delete of a table's configuration needs it. */
  versionToken: string;
}

export interface ReplicationDestinationStatus {
  bucketArn: string;
  tableArn: string | null;
  /** pending, completed or failed. */
  status: string;
  lastReplicated: string | null;
  failureMessage: string | null;
}

export interface TableReplication {
  /** The table's own configuration; the bucket's one also applies when this is null. */
  configuration: ReplicationConfiguration | null;
  destinations: ReplicationDestinationStatus[];
}

function fromSdk(
  versionToken: string | undefined,
  configuration: TableBucketReplicationConfiguration | undefined,
): ReplicationConfiguration {
  const destinations = configuration?.rules?.flatMap((rule) => rule.destinations ?? []) ?? [];
  return {
    roleArn: configuration?.role ?? '',
    destinations: destinations.map((destination) => ({
      bucketArn: destination.destinationTableBucketARN ?? '',
      publishMetrics: destination.metrics?.status === 'enabled',
    })),
    versionToken: versionToken ?? '',
  };
}

function toSdk({ roleArn, destinations }: ReplicationInput): TableBucketReplicationConfiguration {
  const sdkDestinations: ReplicationDestination[] = destinations.map((destination) => ({
    destinationTableBucketARN: destination.bucketArn,
    metrics: { status: destination.publishMetrics ? 'enabled' : 'disabled' },
  }));
  return { role: roleArn, rules: [{ destinations: sdkDestinations }] };
}

async function getTableArn(context: S3AreaContext, id: TableId): Promise<string> {
  const table = await context.s3Tables().send(
    new GetTableCommand({
      tableBucketARN: await tableBucketArn(context, id.bucketName),
      namespace: id.namespace,
      name: id.name,
    }),
  );
  return table.tableARN ?? '';
}

export async function getTableBucketReplication(
  context: S3AreaContext,
  bucketName: string,
): Promise<ReplicationConfiguration | null> {
  const tableBucketARN = await tableBucketArn(context, bucketName);
  return nullWhenMissing(async () => {
    const response = await context
      .s3Tables()
      .send(new GetTableBucketReplicationCommand({ tableBucketARN }));
    return fromSdk(response.versionToken, response.configuration);
  }, isNotFoundException);
}

export async function putTableBucketReplication(
  context: S3AreaContext,
  bucketName: string,
  input: ReplicationInput,
): Promise<void> {
  await context.s3Tables().send(
    new PutTableBucketReplicationCommand({
      tableBucketARN: await tableBucketArn(context, bucketName),
      configuration: toSdk(input),
    }),
  );
}

export async function deleteTableBucketReplication(
  context: S3AreaContext,
  bucketName: string,
): Promise<void> {
  await context.s3Tables().send(
    new DeleteTableBucketReplicationCommand({
      tableBucketARN: await tableBucketArn(context, bucketName),
    }),
  );
}

export async function getTableReplication(
  context: S3AreaContext,
  id: TableId,
): Promise<TableReplication> {
  const tableArn = await getTableArn(context, id);
  const client = context.s3Tables();
  const [configuration, status] = await Promise.all([
    nullWhenMissing(async () => {
      const response = await client.send(new GetTableReplicationCommand({ tableArn }));
      return fromSdk(response.versionToken, response.configuration);
    }, isNotFoundException),
    nullWhenMissing(
      () => client.send(new GetTableReplicationStatusCommand({ tableArn })),
      isNotFoundException,
    ),
  ]);
  return {
    configuration,
    destinations: (status?.destinations ?? []).map((destination) => ({
      bucketArn: destination.destinationTableBucketArn ?? '',
      tableArn: destination.destinationTableArn ?? null,
      status: destination.replicationStatus ?? '',
      lastReplicated: toIso(destination.lastSuccessfulReplicatedUpdate?.timestamp),
      failureMessage: destination.failureMessage ?? null,
    })),
  };
}

export async function putTableReplication(
  context: S3AreaContext,
  id: TableId,
  input: ReplicationInput,
): Promise<void> {
  await context.s3Tables().send(
    new PutTableReplicationCommand({
      tableArn: await getTableArn(context, id),
      configuration: toSdk(input),
    }),
  );
}

/** S3 Tables deletes a table's configuration only with its current version token. */
export async function deleteTableReplication(context: S3AreaContext, id: TableId): Promise<void> {
  const tableArn = await getTableArn(context, id);
  const client = context.s3Tables();
  const { versionToken } = await client.send(new GetTableReplicationCommand({ tableArn }));
  await client.send(new DeleteTableReplicationCommand({ tableArn, versionToken }));
}
