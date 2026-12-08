import type { ReactNode } from 'react';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ecsPaths } from '../ecs-paths';
import { useCluster } from './clusters-queries';

/**
 * Shows a page that works inside one cluster (Create service, Run task) only when the cluster
 * exists, with the cluster page's "Cluster not found" state otherwise.
 */
export function RequireCluster({
  clusterName,
  children,
}: {
  clusterName: string;
  children: ReactNode;
}) {
  const { error, isPending, refetch } = useCluster(clusterName);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Cluster not found"
        message={`The cluster ${clusterName} does not exist in this Region.`}
        backHref={ecsPaths.clusters}
        backText="View clusters"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="cluster" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading cluster" />;
  return children;
}
