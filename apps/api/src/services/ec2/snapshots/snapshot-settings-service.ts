import {
  type CreateVolumePermission,
  DescribeFastSnapshotRestoresCommand,
  type DescribeFastSnapshotRestoreSuccessItem,
  DescribeLockedSnapshotsCommand,
  DescribeSnapshotAttributeCommand,
  DisableFastSnapshotRestoresCommand,
  type EC2Client,
  type EnableFastSnapshotRestoreErrorItem,
  EnableFastSnapshotRestoresCommand,
  type LockedSnapshotsInfo,
  LockSnapshotCommand,
  ModifySnapshotAttributeCommand,
  ModifySnapshotTierCommand,
  RestoreSnapshotTierCommand,
  UnlockSnapshotCommand,
} from '@aws-sdk/client-ec2';
import { toIsoTime } from '../ec2-mappers.js';

const PERMISSION_ATTRIBUTE = 'createVolumePermission';
/** The permission group that makes a snapshot public. */
const PUBLIC_GROUP = 'all';
/** The states of a zone whose fast restore is on or on its way. */
const ACTIVE_RESTORE_STATES = new Set(['enabling', 'optimizing', 'enabled']);

export const LOCK_MODES = ['governance', 'compliance'] as const;
export type LockModeName = (typeof LOCK_MODES)[number];

export interface SnapshotPermissions {
  /** Every AWS account can create volumes from the snapshot. */
  public: boolean;
  accountIds: string[];
}

export interface SnapshotLock {
  /** compliance, governance, compliance-cooloff or expired. */
  state: string | null;
  durationDays: number | null;
  coolOffHours: number | null;
  coolOffExpiresOn: string | null;
  createdOn: string | null;
  durationStartTime: string | null;
  expiresOn: string | null;
}

export interface LockSnapshotInput {
  mode: LockModeName;
  /** Either the days the lock lasts or the time it ends. */
  durationDays?: number;
  expirationDate?: string;
  /** Hours in which a compliance lock can still be changed or removed. */
  coolOffHours?: number;
}

export interface FastSnapshotRestore {
  availabilityZone: string;
  /** enabling, optimizing, enabled, disabling or disabled. */
  state: string | null;
  stateTransitionReason: string | null;
  enabledTime: string | null;
}

export function toSnapshotPermissions(
  permissions: readonly CreateVolumePermission[],
): SnapshotPermissions {
  return {
    public: permissions.some((permission) => permission.Group === PUBLIC_GROUP),
    accountIds: permissions.flatMap((permission) => (permission.UserId ? [permission.UserId] : [])),
  };
}

/** The Add and Remove lists that turn the current permissions into the desired ones. */
export function diffSnapshotPermissions(
  current: SnapshotPermissions,
  desired: SnapshotPermissions,
): { add: CreateVolumePermission[]; remove: CreateVolumePermission[] } {
  const missingIn = (from: SnapshotPermissions, target: SnapshotPermissions) => [
    ...from.accountIds
      .filter((accountId) => !target.accountIds.includes(accountId))
      .map((accountId): CreateVolumePermission => ({ UserId: accountId })),
    ...(from.public && !target.public
      ? [{ Group: PUBLIC_GROUP } satisfies CreateVolumePermission]
      : []),
  ];
  return { add: missingIn(desired, current), remove: missingIn(current, desired) };
}

export function toSnapshotLock(lock: LockedSnapshotsInfo): SnapshotLock {
  return {
    state: lock.LockState ?? null,
    durationDays: lock.LockDuration ?? null,
    coolOffHours: lock.CoolOffPeriod ?? null,
    coolOffExpiresOn: toIsoTime(lock.CoolOffPeriodExpiresOn),
    createdOn: toIsoTime(lock.LockCreatedOn),
    durationStartTime: toIsoTime(lock.LockDurationStartTime),
    expiresOn: toIsoTime(lock.LockExpiresOn),
  };
}

function toFastSnapshotRestore(item: DescribeFastSnapshotRestoreSuccessItem): FastSnapshotRestore {
  return {
    availabilityZone: item.AvailabilityZone ?? '',
    state: item.State ?? null,
    stateTransitionReason: item.StateTransitionReason || null,
    enabledTime: toIsoTime(item.EnabledTime),
  };
}

/** The call answers 200 even when a zone failed, so the failure is in the body. */
function throwOnFailedZones(failures: readonly EnableFastSnapshotRestoreErrorItem[] = []): void {
  const errors = failures.flatMap((item) => item.FastSnapshotRestoreStateErrors ?? []);
  const [first] = errors;
  if (!first) return;
  const message = errors
    .map((error) => `${error.AvailabilityZone ?? ''}: ${error.Error?.Message ?? 'unknown error'}`)
    .join(' ');
  throw Object.assign(new Error(message), {
    name: first.Error?.Code ?? 'FastSnapshotRestoreFailed',
    $metadata: { httpStatusCode: 400 },
  });
}

/** What the console groups under Snapshot settings and Archiving. */
export function createSnapshotSettingsService(getClient: () => EC2Client) {
  async function getPermissions(snapshotId: string): Promise<SnapshotPermissions> {
    const response = await getClient().send(
      new DescribeSnapshotAttributeCommand({
        SnapshotId: snapshotId,
        Attribute: PERMISSION_ATTRIBUTE,
      }),
    );
    return toSnapshotPermissions(response.CreateVolumePermissions ?? []);
  }

  /** Replaces the permissions with the given ones, sending only what changed. */
  async function setPermissions(snapshotId: string, desired: SnapshotPermissions): Promise<void> {
    const { add, remove } = diffSnapshotPermissions(await getPermissions(snapshotId), desired);
    if (add.length === 0 && remove.length === 0) return;
    await getClient().send(
      new ModifySnapshotAttributeCommand({
        SnapshotId: snapshotId,
        Attribute: PERMISSION_ATTRIBUTE,
        CreateVolumePermission: {
          Add: add.length > 0 ? add : undefined,
          Remove: remove.length > 0 ? remove : undefined,
        },
      }),
    );
  }

  /** Reads every lock: asking for one unlocked snapshot by ID answers SnapshotLockNotFound. */
  async function getLock(snapshotId: string): Promise<SnapshotLock | null> {
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new DescribeLockedSnapshotsCommand({ NextToken: nextToken }),
      );
      const lock = page.Snapshots?.find((candidate) => candidate.SnapshotId === snapshotId);
      if (lock) return toSnapshotLock(lock);
      nextToken = page.NextToken;
    } while (nextToken);
    return null;
  }

  async function lockSnapshot(snapshotId: string, input: LockSnapshotInput): Promise<void> {
    await getClient().send(
      new LockSnapshotCommand({
        SnapshotId: snapshotId,
        LockMode: input.mode,
        LockDuration: input.durationDays,
        ExpirationDate: input.expirationDate ? new Date(input.expirationDate) : undefined,
        CoolOffPeriod: input.coolOffHours,
      }),
    );
  }

  async function unlockSnapshot(snapshotId: string): Promise<void> {
    await getClient().send(new UnlockSnapshotCommand({ SnapshotId: snapshotId }));
  }

  async function listFastRestores(snapshotId: string): Promise<FastSnapshotRestore[]> {
    const response = await getClient().send(
      new DescribeFastSnapshotRestoresCommand({
        Filters: [{ Name: 'snapshot-id', Values: [snapshotId] }],
      }),
    );
    return (response.FastSnapshotRestores ?? [])
      .map(toFastSnapshotRestore)
      .sort((left, right) => left.availabilityZone.localeCompare(right.availabilityZone));
  }

  /** Turns fast restore on in exactly the given zones. */
  async function setFastRestores(snapshotId: string, zones: readonly string[]): Promise<void> {
    const active = (await listFastRestores(snapshotId))
      .filter((restore) => ACTIVE_RESTORE_STATES.has(restore.state ?? ''))
      .map((restore) => restore.availabilityZone);
    const enable = zones.filter((zone) => !active.includes(zone));
    const disable = active.filter((zone) => !zones.includes(zone));
    if (enable.length > 0) {
      const response = await getClient().send(
        new EnableFastSnapshotRestoresCommand({
          SourceSnapshotIds: [snapshotId],
          AvailabilityZones: enable,
        }),
      );
      throwOnFailedZones(response.Unsuccessful);
    }
    if (disable.length > 0) {
      const response = await getClient().send(
        new DisableFastSnapshotRestoresCommand({
          SourceSnapshotIds: [snapshotId],
          AvailabilityZones: disable,
        }),
      );
      throwOnFailedZones(response.Unsuccessful);
    }
  }

  async function archiveSnapshot(snapshotId: string): Promise<void> {
    await getClient().send(
      new ModifySnapshotTierCommand({ SnapshotId: snapshotId, StorageTier: 'archive' }),
    );
  }

  /** Restores for the given days, or for good; the days of a temporary restore can be changed. */
  async function restoreSnapshot(snapshotId: string, temporaryDays?: number): Promise<void> {
    await getClient().send(
      new RestoreSnapshotTierCommand({
        SnapshotId: snapshotId,
        TemporaryRestoreDays: temporaryDays,
        PermanentRestore: temporaryDays === undefined ? true : undefined,
      }),
    );
  }

  return {
    getPermissions,
    setPermissions,
    getLock,
    lockSnapshot,
    unlockSnapshot,
    listFastRestores,
    setFastRestores,
    archiveSnapshot,
    restoreSnapshot,
  };
}
