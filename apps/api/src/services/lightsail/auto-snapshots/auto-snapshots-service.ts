import {
  type AddOn,
  type AutoSnapshotDetails,
  CopySnapshotCommand,
  DeleteAutoSnapshotCommand,
  DisableAddOnCommand,
  EnableAddOnCommand,
  GetAutoSnapshotsCommand,
  GetDiskCommand,
  GetInstanceCommand,
} from '@aws-sdk/client-lightsail';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { LightsailRequestError } from '../instances/lightsail-request-error.js';
import type { LightsailContext } from '../lightsail-context.js';
import { toIso } from '../lightsail-mappers.js';

export const AUTO_SNAPSHOT_ADD_ON = 'AutoSnapshot';
const ENABLED = 'Enabled';

/** The collections whose resources can have automatic snapshots. */
export const AUTO_SNAPSHOT_COLLECTIONS = ['instances', 'disks'] as const;
export type AutoSnapshotCollection = (typeof AUTO_SNAPSHOT_COLLECTIONS)[number];

export interface LightsailAddOn {
  name: string;
  /** Enabled or Disabled. A disabled add-on keeps its time. */
  status: string | null;
  /** The daily snapshot time in UTC, "HH:00". */
  snapshotTimeOfDay: string | null;
  nextSnapshotTimeOfDay: string | null;
}

export interface AutoSnapshot {
  /** The day it was taken (YYYY-MM-DD), which is also what names it. */
  date: string;
  createdAt: string | null;
  /** Success, Failed, InProgress, NotFound. */
  status: string | null;
  fromAttachedDisks: { path: string | null; sizeInGb: number | null }[];
}

/** What the page showed: the switch and the daily time. */
export interface LoadedAutoSnapshotSetting {
  enabled: boolean;
  snapshotTimeOfDay: string | null;
}

export interface AutoSnapshotSetting {
  enabled: boolean;
  /** "HH:00" in UTC; the emulator picks one when it is omitted. */
  snapshotTimeOfDay?: string;
  loaded?: LoadedAutoSnapshotSetting;
}

export function toAddOn(addOn: AddOn): LightsailAddOn {
  return {
    name: addOn.name ?? '',
    status: addOn.status ?? null,
    snapshotTimeOfDay: addOn.snapshotTimeOfDay ?? null,
    nextSnapshotTimeOfDay: addOn.nextSnapshotTimeOfDay ?? null,
  };
}

export function toAutoSnapshot(snapshot: AutoSnapshotDetails): AutoSnapshot {
  return {
    date: snapshot.date ?? '',
    createdAt: toIso(snapshot.createdAt),
    status: snapshot.status ?? null,
    fromAttachedDisks: (snapshot.fromAttachedDisks ?? []).map((disk) => ({
      path: disk.path ?? null,
      sizeInGb: disk.sizeInGb ?? null,
    })),
  };
}

async function readAddOns(
  context: LightsailContext,
  collection: AutoSnapshotCollection,
  resourceName: string,
): Promise<AddOn[]> {
  if (collection === 'disks') {
    const output = await context.lightsail().send(new GetDiskCommand({ diskName: resourceName }));
    return output.disk?.addOns ?? [];
  }
  const output = await context
    .lightsail()
    .send(new GetInstanceCommand({ instanceName: resourceName }));
  return output.instance?.addOns ?? [];
}

async function readSetting(
  context: LightsailContext,
  collection: AutoSnapshotCollection,
  resourceName: string,
): Promise<LoadedAutoSnapshotSetting> {
  const addOns = await readAddOns(context, collection, resourceName);
  const addOn = addOns.find((candidate) => candidate.name === AUTO_SNAPSHOT_ADD_ON);
  return {
    enabled: addOn?.status === ENABLED,
    snapshotTimeOfDay: addOn?.snapshotTimeOfDay ?? null,
  };
}

export async function listAutoSnapshots(
  context: LightsailContext,
  resourceName: string,
): Promise<AutoSnapshot[]> {
  const output = await context.lightsail().send(new GetAutoSnapshotsCommand({ resourceName }));
  return (output.autoSnapshots ?? []).map(toAutoSnapshot);
}

/**
 * Turns automatic snapshots on, changes their time, or turns them off. One call does both of the
 * first two, so with `loaded` a new time doesn't turn them on again after they were turned off
 * elsewhere. Turning them off undoes nothing else, so that needs no check.
 */
export async function setAutoSnapshot(
  context: LightsailContext,
  collection: AutoSnapshotCollection,
  resourceName: string,
  { enabled, snapshotTimeOfDay, loaded }: AutoSnapshotSetting,
): Promise<void> {
  if (!enabled) {
    await context
      .lightsail()
      .send(new DisableAddOnCommand({ resourceName, addOnType: AUTO_SNAPSHOT_ADD_ON }));
    return;
  }
  if (loaded) {
    const current = await readSetting(context, collection, resourceName);
    assertLoadedState(`The automatic snapshot setting of ${resourceName}`, loaded, current);
  }
  await context.lightsail().send(
    new EnableAddOnCommand({
      resourceName,
      addOnRequest: {
        addOnType: AUTO_SNAPSHOT_ADD_ON,
        autoSnapshotAddOnRequest: snapshotTimeOfDay ? { snapshotTimeOfDay } : undefined,
      },
    }),
  );
}

/** Lightsail deletes the oldest one by itself, and then answers with a technical text. */
async function assertAutoSnapshotExists(
  context: LightsailContext,
  resourceName: string,
  date: string,
): Promise<void> {
  const snapshots = await listAutoSnapshots(context, resourceName);
  if (snapshots.some((snapshot) => snapshot.date === date)) return;
  throw new LightsailRequestError(
    'OperationFailureException',
    `The automatic snapshot of ${date} no longer exists.`,
  );
}

export async function deleteAutoSnapshot(
  context: LightsailContext,
  resourceName: string,
  date: string,
): Promise<void> {
  await assertAutoSnapshotExists(context, resourceName, date);
  await context.lightsail().send(new DeleteAutoSnapshotCommand({ resourceName, date }));
}

/**
 * Copies an automatic snapshot to a manual one, which stays until the user deletes it. It shows
 * up with the instance or disk snapshots.
 */
export async function keepAutoSnapshot(
  context: LightsailContext,
  resourceName: string,
  date: string,
  snapshotName: string,
): Promise<void> {
  await assertAutoSnapshotExists(context, resourceName, date);
  await context.lightsail().send(
    new CopySnapshotCommand({
      sourceResourceName: resourceName,
      restoreDate: date,
      targetSnapshotName: snapshotName,
      sourceRegion: context.region as 'us-east-1',
    }),
  );
}
