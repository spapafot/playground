import {
  CreateRelationalDatabaseSnapshotCommand,
  DeleteRelationalDatabaseSnapshotCommand,
  GetRelationalDatabaseSnapshotCommand,
  GetRelationalDatabaseSnapshotsCommand,
  type RelationalDatabaseSnapshot,
} from '@aws-sdk/client-lightsail';
import type { LightsailContext } from '../lightsail-context.js';
import {
  type LightsailLocation,
  type LightsailTag,
  type LightsailTagInput,
  toIso,
  toLocation,
  toSdkTags,
  toTags,
} from '../lightsail-mappers.js';
import { collectPages } from '../lightsail-pages.js';

/** A manual (or final) snapshot of a managed database. */
export interface DatabaseSnapshotSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  engine: string | null;
  engineVersion: string | null;
  sizeInGb: number | null;
  /** creating, available ... */
  state: string;
  fromDatabaseName: string | null;
  fromDatabaseArn: string | null;
  /** A database created from the snapshot needs a bundle at least this large. */
  fromBundleId: string | null;
  fromBlueprintId: string | null;
  tags: LightsailTag[];
}

export interface CreateDatabaseSnapshotInput {
  databaseName: string;
  snapshotName: string;
  tags?: readonly LightsailTagInput[];
}

export function toDatabaseSnapshotSummary(
  snapshot: RelationalDatabaseSnapshot,
  region: string,
): DatabaseSnapshotSummary {
  return {
    name: snapshot.name ?? '',
    arn: snapshot.arn ?? null,
    createdAt: toIso(snapshot.createdAt),
    location: toLocation(snapshot.location, region),
    engine: snapshot.engine ?? null,
    engineVersion: snapshot.engineVersion ?? null,
    sizeInGb: snapshot.sizeInGb ?? null,
    state: snapshot.state ?? 'unknown',
    fromDatabaseName: snapshot.fromRelationalDatabaseName ?? null,
    fromDatabaseArn: snapshot.fromRelationalDatabaseArn ?? null,
    fromBundleId: snapshot.fromRelationalDatabaseBundleId ?? null,
    fromBlueprintId: snapshot.fromRelationalDatabaseBlueprintId ?? null,
    tags: toTags(snapshot.tags),
  };
}

export async function listDatabaseSnapshots(
  context: LightsailContext,
): Promise<DatabaseSnapshotSummary[]> {
  const snapshots = await collectPages(async (pageToken) => {
    const output = await context
      .lightsail()
      .send(new GetRelationalDatabaseSnapshotsCommand({ pageToken }));
    return { items: output.relationalDatabaseSnapshots, nextPageToken: output.nextPageToken };
  });
  return snapshots.map((snapshot) => toDatabaseSnapshotSummary(snapshot, context.region));
}

export async function getDatabaseSnapshot(
  context: LightsailContext,
  name: string,
): Promise<DatabaseSnapshotSummary> {
  const output = await context
    .lightsail()
    .send(new GetRelationalDatabaseSnapshotCommand({ relationalDatabaseSnapshotName: name }));
  return toDatabaseSnapshotSummary(output.relationalDatabaseSnapshot ?? { name }, context.region);
}

export async function createDatabaseSnapshot(
  context: LightsailContext,
  input: CreateDatabaseSnapshotInput,
): Promise<DatabaseSnapshotSummary> {
  await context.lightsail().send(
    new CreateRelationalDatabaseSnapshotCommand({
      relationalDatabaseName: input.databaseName,
      relationalDatabaseSnapshotName: input.snapshotName,
      tags: toSdkTags(input.tags),
    }),
  );
  return getDatabaseSnapshot(context, input.snapshotName);
}

export async function deleteDatabaseSnapshot(
  context: LightsailContext,
  name: string,
): Promise<void> {
  await context
    .lightsail()
    .send(new DeleteRelationalDatabaseSnapshotCommand({ relationalDatabaseSnapshotName: name }));
}
