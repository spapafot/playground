import type { ReactNode } from 'react';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { cognitoPaths } from '../cognito-paths';
import { useUserPool } from '../cognito-queries';
import type { UserPoolDetail } from '../cognito-types';

interface PoolContentProps {
  poolId: string;
  children: (pool: UserPoolDetail) => ReactNode;
}

export function UserPoolNotFound({ poolId }: { poolId: string }) {
  return (
    <NotFoundState
      title="User pool not found"
      message={`The user pool ${poolId} does not exist.`}
      backHref={cognitoPaths.userPools}
      backText="Go to user pools"
    />
  );
}

/** The loading, not-found and error states every pool page shares; renders children once loaded. */
export function PoolContent({ poolId, children }: PoolContentProps) {
  const { data: pool, error, refetch } = useUserPool(poolId);

  if (isNotFound(error)) return <UserPoolNotFound poolId={poolId} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="user pool" onRetry={() => void refetch()} />
    );
  }
  if (!pool) return <LoadingState text="Loading user pool" />;
  return <>{children(pool)}</>;
}
