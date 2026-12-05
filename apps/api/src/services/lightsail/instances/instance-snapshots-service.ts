import {
  CreateInstanceSnapshotCommand,
  DeleteInstanceSnapshotCommand,
  GetInstanceSnapshotCommand,
  GetInstanceSnapshotsCommand,
  type InstanceSnapshot,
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

/** A disk that was attached to the instance when the snapshot was taken. */
export interface SnapshotDisk {
  name: string | null;
  path: string | null;
  sizeInGb: number | null;
}

/** A manual or automatic-turned-manual snapshot of an instance. */
export interface InstanceSnapshotSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  /** pending, available, error. */
  state: string;
  progress: string | null;
  sizeInGb: number | null;
  fromInstanceName: string | null;
  fromBlueprintId: string | null;
  fromBundleId: string | null;
  isFromAutoSnapshot: boolean;
  fromAttachedDisks: SnapshotDisk[];
  tags: LightsailTag[];
}

export function toInstanceSnapshotSummary(
  snapshot: InstanceSnapshot,
  region: string,
): InstanceSnapshotSummary {
  return {
    name: snapshot.name ?? '',
    arn: snapshot.arn ?? null,
    createdAt: toIso(snapshot.createdAt),
    location: toLocation(snapshot.location, region),
    state: snapshot.state ?? 'unknown',
    progress: snapshot.progress ?? null,
    sizeInGb: snapshot.sizeInGb ?? null,
    fromInstanceName: snapshot.fromInstanceName ?? null,
    fromBlueprintId: snapshot.fromBlueprintId ?? null,
    fromBundleId: snapshot.fromBundleId ?? null,
    isFromAutoSnapshot: snapshot.isFromAutoSnapshot ?? false,
    fromAttachedDisks: (snapshot.fromAttachedDisks ?? []).map((disk) => ({
      name: disk.name ?? null,
      path: disk.path ?? null,
      sizeInGb: disk.sizeInGb ?? null,
    })),
    tags: toTags(snapshot.tags),
  };
}

export async function listInstanceSnapshots(
  context: LightsailContext,
): Promise<InstanceSnapshotSummary[]> {
  const snapshots = await collectPages(async (pageToken) => {
    const output = await context.lightsail().send(new GetInstanceSnapshotsCommand({ pageToken }));
    return { items: output.instanceSnapshots, nextPageToken: output.nextPageToken };
  });
  return snapshots.map((snapshot) => toInstanceSnapshotSummary(snapshot, context.region));
}

export async function getInstanceSnapshot(
  context: LightsailContext,
  instanceSnapshotName: string,
): Promise<InstanceSnapshotSummary> {
  const output = await context
    .lightsail()
    .send(new GetInstanceSnapshotCommand({ instanceSnapshotName }));
  return toInstanceSnapshotSummary(output.instanceSnapshot ?? {}, context.region);
}

/** The snapshot starts pending and is available about half a second later. */
export async function createInstanceSnapshot(
  context: LightsailContext,
  instanceName: string,
  instanceSnapshotName: string,
  tags: readonly LightsailTagInput[],
): Promise<InstanceSnapshotSummary> {
  await context.lightsail().send(
    new CreateInstanceSnapshotCommand({
      instanceName,
      instanceSnapshotName,
      tags: toSdkTags(tags),
    }),
  );
  return getInstanceSnapshot(context, instanceSnapshotName);
}

export async function deleteInstanceSnapshot(
  context: LightsailContext,
  instanceSnapshotName: string,
): Promise<void> {
  await context.lightsail().send(new DeleteInstanceSnapshotCommand({ instanceSnapshotName }));
}
