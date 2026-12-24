import type { ReactNode } from 'react';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ec2Paths } from '../ec2-paths';
import { useSnapshot } from './snapshots-queries';
import type { SnapshotSummary } from './snapshots-types';

/** Loads the snapshot of a form page, with the loading, not-found and error states. */
export function SnapshotLoader({
  snapshotId,
  children,
}: {
  snapshotId: string;
  children: (snapshot: SnapshotSummary) => ReactNode;
}) {
  const snapshot = useSnapshot(snapshotId);
  if (snapshot.isPending) return <LoadingState text="Loading snapshot" />;
  if (snapshot.error) {
    return isNotFound(snapshot.error) ? (
      <NotFoundState
        title="Snapshot not found"
        message={`The snapshot ${snapshotId} does not exist.`}
        backHref={ec2Paths.snapshots}
        backText="Go to Snapshots"
      />
    ) : (
      <ResourceErrorAlert
        error={snapshot.error}
        resourceLabel="snapshot"
        onRetry={() => void snapshot.refetch()}
      />
    );
  }
  return <>{children(snapshot.data)}</>;
}
