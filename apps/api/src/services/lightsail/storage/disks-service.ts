import {
  AttachDiskCommand,
  CreateDiskCommand,
  CreateDiskFromSnapshotCommand,
  DeleteDiskCommand,
  DetachDiskCommand,
  type Disk,
  GetDiskCommand,
  GetDisksCommand,
} from '@aws-sdk/client-lightsail';
import { type LightsailAddOn, toAddOn } from '../auto-snapshots/auto-snapshots-service.js';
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

/** An additional block storage disk; system disks are listed on their instance only. */
export interface DiskSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  sizeInGb: number;
  iops: number | null;
  /** pending, available, in-use, error. */
  state: string;
  isAttached: boolean;
  attachedTo: string | null;
  /** The device path on the instance, for example /dev/xvdf. */
  path: string | null;
  addOns: LightsailAddOn[];
  tags: LightsailTag[];
}

export interface CreateDiskInput {
  diskName: string;
  availabilityZone: string;
  sizeInGb: number;
  tags?: readonly LightsailTagInput[];
}

export interface CreateDiskFromSnapshotInput extends CreateDiskInput {
  /** The new disk must be at least as large as the disk the snapshot was taken of. */
  diskSnapshotName: string;
}

export function toDiskSummary(disk: Disk, region: string): DiskSummary {
  return {
    name: disk.name ?? '',
    arn: disk.arn ?? null,
    createdAt: toIso(disk.createdAt),
    location: toLocation(disk.location, region),
    sizeInGb: disk.sizeInGb ?? 0,
    iops: disk.iops ?? null,
    state: disk.state ?? 'unknown',
    isAttached: disk.isAttached ?? false,
    attachedTo: disk.attachedTo ?? null,
    path: disk.path ?? null,
    addOns: (disk.addOns ?? []).map(toAddOn),
    tags: toTags(disk.tags),
  };
}

export async function listDisks(context: LightsailContext): Promise<DiskSummary[]> {
  const disks = await collectPages(async (pageToken) => {
    const output = await context.lightsail().send(new GetDisksCommand({ pageToken }));
    return { items: output.disks, nextPageToken: output.nextPageToken };
  });
  return disks.map((disk) => toDiskSummary(disk, context.region));
}

export async function getDisk(context: LightsailContext, diskName: string): Promise<DiskSummary> {
  const output = await context.lightsail().send(new GetDiskCommand({ diskName }));
  return toDiskSummary(output.disk ?? { name: diskName }, context.region);
}

/** The disk starts pending and is available about half a second later. */
export async function createDisk(
  context: LightsailContext,
  input: CreateDiskInput,
): Promise<DiskSummary> {
  await context.lightsail().send(
    new CreateDiskCommand({
      diskName: input.diskName,
      availabilityZone: input.availabilityZone,
      sizeInGb: input.sizeInGb,
      tags: toSdkTags(input.tags),
    }),
  );
  return getDisk(context, input.diskName);
}

/**
 * The emulator refuses a snapshot that is still pending (409) and a size below the snapshot's
 * (400 with its message); the new disk can be in any zone of the Region.
 */
export async function createDiskFromSnapshot(
  context: LightsailContext,
  input: CreateDiskFromSnapshotInput,
): Promise<DiskSummary> {
  await context.lightsail().send(
    new CreateDiskFromSnapshotCommand({
      diskName: input.diskName,
      diskSnapshotName: input.diskSnapshotName,
      availabilityZone: input.availabilityZone,
      sizeInGb: input.sizeInGb,
      tags: toSdkTags(input.tags),
    }),
  );
  return getDisk(context, input.diskName);
}

/**
 * The emulator refuses an attached disk (OperationFailureException, 409), and a disk with
 * automatic snapshots on unless forceDeleteAddOns is set. Those snapshots go with the disk.
 */
export async function deleteDisk(
  context: LightsailContext,
  diskName: string,
  forceDeleteAddOns: boolean,
): Promise<void> {
  await context.lightsail().send(new DeleteDiskCommand({ diskName, forceDeleteAddOns }));
}

/** Attaching works on a running instance; the disk must be in the instance's zone. */
export async function attachDisk(
  context: LightsailContext,
  diskName: string,
  instanceName: string,
  diskPath: string,
): Promise<void> {
  await context
    .lightsail()
    .send(new AttachDiskCommand({ diskName, instanceName, diskPath, autoMounting: true }));
}

/** The emulator refuses this while the instance runs (OperationFailureException, 409). */
export async function detachDisk(context: LightsailContext, diskName: string): Promise<void> {
  await context.lightsail().send(new DetachDiskCommand({ diskName }));
}
