import {
  CreateDiskSnapshotCommand,
  DeleteDiskSnapshotCommand,
  type DiskSnapshot,
  GetDiskSnapshotCommand,
  GetDiskSnapshotsCommand,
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

/** A snapshot of a block storage disk (or of an instance's system disk). */
export interface DiskSnapshotSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  /** A disk created from the snapshot needs at least this size. */
  sizeInGb: number | null;
  /** pending, completed, error, unknown. */
  state: string;
  /** "0%" to "100%". */
  progress: string | null;
  fromDiskName: string | null;
  fromDiskArn: string | null;
  fromInstanceName: string | null;
  fromInstanceArn: string | null;
  isFromAutoSnapshot: boolean;
  tags: LightsailTag[];
}

export interface CreateDiskSnapshotInput {
  diskName: string;
  snapshotName: string;
  tags?: readonly LightsailTagInput[];
}

export function toDiskSnapshotSummary(snapshot: DiskSnapshot, region: string): DiskSnapshotSummary {
  return {
    name: snapshot.name ?? '',
    arn: snapshot.arn ?? null,
    createdAt: toIso(snapshot.createdAt),
    location: toLocation(snapshot.location, region),
    sizeInGb: snapshot.sizeInGb ?? null,
    state: snapshot.state ?? 'unknown',
    progress: snapshot.progress ?? null,
    fromDiskName: snapshot.fromDiskName ?? null,
    fromDiskArn: snapshot.fromDiskArn ?? null,
    fromInstanceName: snapshot.fromInstanceName ?? null,
    fromInstanceArn: snapshot.fromInstanceArn ?? null,
    isFromAutoSnapshot: snapshot.isFromAutoSnapshot ?? false,
    tags: toTags(snapshot.tags),
  };
}

export async function listDiskSnapshots(context: LightsailContext): Promise<DiskSnapshotSummary[]> {
  const snapshots = await collectPages(async (pageToken) => {
    const output = await context.lightsail().send(new GetDiskSnapshotsCommand({ pageToken }));
    return { items: output.diskSnapshots, nextPageToken: output.nextPageToken };
  });
  return snapshots.map((snapshot) => toDiskSnapshotSummary(snapshot, context.region));
}

export async function getDiskSnapshot(
  context: LightsailContext,
  name: string,
): Promise<DiskSnapshotSummary> {
  const output = await context
    .lightsail()
    .send(new GetDiskSnapshotCommand({ diskSnapshotName: name }));
  return toDiskSnapshotSummary(output.diskSnapshot ?? { name }, context.region);
}

/** The snapshot starts pending and is completed about half a second later. */
export async function createDiskSnapshot(
  context: LightsailContext,
  input: CreateDiskSnapshotInput,
): Promise<DiskSnapshotSummary> {
  await context.lightsail().send(
    new CreateDiskSnapshotCommand({
      diskName: input.diskName,
      diskSnapshotName: input.snapshotName,
      tags: toSdkTags(input.tags),
    }),
  );
  return getDiskSnapshot(context, input.snapshotName);
}

export async function deleteDiskSnapshot(context: LightsailContext, name: string): Promise<void> {
  await context.lightsail().send(new DeleteDiskSnapshotCommand({ diskSnapshotName: name }));
}
