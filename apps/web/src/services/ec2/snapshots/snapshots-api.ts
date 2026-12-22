import { request } from '../../../api/client';
import type {
  CopySnapshotInput,
  CreateImageFromSnapshotInput,
  CreateSnapshotInput,
  FastSnapshotRestore,
  LockSnapshotInput,
  SnapshotLock,
  SnapshotPermissions,
  SnapshotScope,
  SnapshotSummary,
} from './snapshots-types';

const SNAPSHOTS_API_PATH = '/ec2/snapshots';

function snapshotPath(snapshotId: string): string {
  return `${SNAPSHOTS_API_PATH}/${encodeURIComponent(snapshotId)}`;
}

export const snapshotsApi = {
  listSnapshots: async (scope: SnapshotScope): Promise<SnapshotSummary[]> =>
    (await request<{ snapshots: SnapshotSummary[] }>(`${SNAPSHOTS_API_PATH}?scope=${scope}`))
      .snapshots,

  getSnapshot: async (snapshotId: string): Promise<SnapshotSummary> =>
    (await request<{ snapshot: SnapshotSummary }>(snapshotPath(snapshotId))).snapshot,

  /** One snapshot for a volume, one per attached volume for an instance. */
  createSnapshots: async (input: CreateSnapshotInput): Promise<SnapshotSummary[]> =>
    (
      await request<{ snapshots: SnapshotSummary[] }>(SNAPSHOTS_API_PATH, {
        method: 'POST',
        body: input,
      })
    ).snapshots,

  /** Answers the copy's snapshot ID. */
  copySnapshot: async (snapshotId: string, input: CopySnapshotInput): Promise<string> =>
    (
      await request<{ snapshotId: string }>(`${snapshotPath(snapshotId)}/copy`, {
        method: 'POST',
        body: input,
      })
    ).snapshotId,

  deleteSnapshot: (snapshotId: string): Promise<void> =>
    request<void>(snapshotPath(snapshotId), { method: 'DELETE' }),

  /** Answers the new AMI's ID. */
  createImage: async (snapshotId: string, input: CreateImageFromSnapshotInput): Promise<string> =>
    (
      await request<{ imageId: string }>(`${snapshotPath(snapshotId)}/image`, {
        method: 'POST',
        body: input,
      })
    ).imageId,

  getPermissions: async (snapshotId: string): Promise<SnapshotPermissions> =>
    (await request<{ permissions: SnapshotPermissions }>(`${snapshotPath(snapshotId)}/permissions`))
      .permissions,

  setPermissions: (snapshotId: string, permissions: SnapshotPermissions): Promise<void> =>
    request<void>(`${snapshotPath(snapshotId)}/permissions`, { method: 'PUT', body: permissions }),

  getLock: async (snapshotId: string): Promise<SnapshotLock | null> =>
    (await request<{ lock: SnapshotLock | null }>(`${snapshotPath(snapshotId)}/lock`)).lock,

  lockSnapshot: (snapshotId: string, input: LockSnapshotInput): Promise<void> =>
    request<void>(`${snapshotPath(snapshotId)}/lock`, { method: 'PUT', body: input }),

  unlockSnapshot: (snapshotId: string): Promise<void> =>
    request<void>(`${snapshotPath(snapshotId)}/lock`, { method: 'DELETE' }),

  listFastRestores: async (snapshotId: string): Promise<FastSnapshotRestore[]> =>
    (
      await request<{ fastRestores: FastSnapshotRestore[] }>(
        `${snapshotPath(snapshotId)}/fast-restores`,
      )
    ).fastRestores,

  /** Turns fast restore on in exactly these zones. */
  setFastRestores: (snapshotId: string, availabilityZones: string[]): Promise<void> =>
    request<void>(`${snapshotPath(snapshotId)}/fast-restores`, {
      method: 'PUT',
      body: { availabilityZones },
    }),

  archiveSnapshot: (snapshotId: string): Promise<void> =>
    request<void>(`${snapshotPath(snapshotId)}/archive`, { method: 'POST' }),

  /** Without days the snapshot is restored for good. */
  restoreSnapshot: (snapshotId: string, temporaryDays?: number): Promise<void> =>
    request<void>(`${snapshotPath(snapshotId)}/restore`, {
      method: 'POST',
      body: { temporaryDays },
    }),
};
