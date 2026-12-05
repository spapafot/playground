import type { ReactNode } from 'react';

import { isNotFound } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { cognitoPaths } from '../../cognito-paths';
import { useUserPool } from '../../cognito-queries';
import type { UserPoolDetail } from '../../cognito-types';
import { useMfaConfig } from '../authentication-queries';
import type { MfaConfigDetail } from '../authentication-types';

function PoolNotFound({ poolId }: { poolId: string }) {
  return (
    <NotFoundState
      title="User pool not found"
      message={`The user pool ${poolId} does not exist.`}
      backHref={cognitoPaths.userPools}
      backText="Go to user pools"
    />
  );
}

/** The pool's loading, not-found and error states; renders children once it is loaded. */
export function PoolSettingsContent({
  poolId,
  children,
}: {
  poolId: string;
  children: (pool: UserPoolDetail) => ReactNode;
}) {
  const { data: pool, error, refetch } = useUserPool(poolId);

  if (isNotFound(error)) return <PoolNotFound poolId={poolId} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="user pool" onRetry={() => void refetch()} />
    );
  }
  if (!pool) return <LoadingState text="Loading user pool" />;
  return <>{children(pool)}</>;
}

/** For the forms that also need the MFA and passkey configuration. */
export function PoolAndMfaContent({
  poolId,
  children,
}: {
  poolId: string;
  children: (pool: UserPoolDetail, mfaConfig: MfaConfigDetail) => ReactNode;
}) {
  const mfaConfig = useMfaConfig(poolId);

  return (
    <PoolSettingsContent poolId={poolId}>
      {(pool) => {
        if (mfaConfig.error) {
          return (
            <ResourceErrorAlert
              error={mfaConfig.error}
              resourceLabel="MFA configuration"
              onRetry={() => void mfaConfig.refetch()}
            />
          );
        }
        if (!mfaConfig.data) return <LoadingState text="Loading MFA configuration" />;
        return children(pool, mfaConfig.data);
      }}
    </PoolSettingsContent>
  );
}
