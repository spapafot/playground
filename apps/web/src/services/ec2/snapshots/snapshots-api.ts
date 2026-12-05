import { request } from '../../../api/client';
import type {
  CopySnapshotInput,
  CreateSnapshotInput,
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
};
