import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { resourceApiPath } from '../lightsail-api';
import { lightsailQueryKeys, pollWhile, useLightsailMutation } from '../lightsail-queries';
import type { AutoSnapshot, AutoSnapshotSetting, AutoSnapshotSource } from './auto-snapshots-types';

const IN_PROGRESS = 'InProgress';

function snapshotPath({ collection, name }: AutoSnapshotSource, date: string): string {
  return `${resourceApiPath(collection, name)}/auto-snapshots/${encodeURIComponent(date)}`;
}

/** Under the resource's own key, so a change of the setting refreshes the history as well. */
function autoSnapshotsKey({ collection, name }: AutoSnapshotSource) {
  return [...lightsailQueryKeys[collection], name, 'auto-snapshots'] as const;
}

/** Lightsail takes the first snapshot soon after they are turned on: isAwaitingFirst polls for it. */
export function useAutoSnapshots(
  source: AutoSnapshotSource,
  isAwaitingFirst: boolean,
): UseQueryResult<AutoSnapshot[], ApiError> {
  return useQuery<AutoSnapshot[], ApiError>({
    queryKey: autoSnapshotsKey(source),
    queryFn: async () =>
      (
        await request<{ autoSnapshots: AutoSnapshot[] }>(
          `${resourceApiPath(source.collection, source.name)}/auto-snapshots`,
        )
      ).autoSnapshots,
    refetchInterval: pollWhile(
      (snapshots: AutoSnapshot[]) =>
        (isAwaitingFirst && snapshots.length === 0) ||
        snapshots.some((snapshot) => snapshot.status === IN_PROGRESS),
    ),
  });
}

export function useSetAutoSnapshot({
  collection,
  name,
}: AutoSnapshotSource): UseMutationResult<void, ApiError, AutoSnapshotSetting> {
  return useLightsailMutation(
    (setting: AutoSnapshotSetting) =>
      request<void>(`${resourceApiPath(collection, name)}/auto-snapshot`, {
        method: 'PUT',
        body: setting,
      }),
    [lightsailQueryKeys[collection]],
  );
}

export function useDeleteAutoSnapshot(
  source: AutoSnapshotSource,
): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(
    (date: string) => request<void>(snapshotPath(source, date), { method: 'DELETE' }),
    [autoSnapshotsKey(source)],
  );
}

export interface KeepAutoSnapshotInput {
  date: string;
  snapshotName: string;
}

/** Copies an automatic snapshot to a manual one of the same resource. */
export function useKeepAutoSnapshot(
  source: AutoSnapshotSource,
): UseMutationResult<void, ApiError, KeepAutoSnapshotInput> {
  return useLightsailMutation(
    ({ date, snapshotName }: KeepAutoSnapshotInput) =>
      request<void>(`${snapshotPath(source, date)}/keep`, {
        method: 'POST',
        body: { snapshotName },
      }),
    // The automatic ones too: a refused copy can mean that this one is gone
    [lightsailQueryKeys.snapshots, autoSnapshotsKey(source)],
  );
}
