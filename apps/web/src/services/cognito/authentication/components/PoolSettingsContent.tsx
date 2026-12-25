import type { ReactNode } from 'react';

import { isNotFound } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { cognitoPaths } from '../../cognito-paths';
import { useUserPool } from '../../cognito-queries';
import type { UserPoolDetail } from '../../cognito-types';
import { EditFormLoader } from '../../EditFormLoader';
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

/** For an edit form, see EditFormLoader. */
export function OpenedPoolSettings({
  poolId,
  children,
}: {
  poolId: string;
  children: (pool: UserPoolDetail) => ReactNode;
}) {
  return (
    <EditFormLoader
      query={useUserPool(poolId)}
      resourceLabel="user pool"
      notFound={<PoolNotFound poolId={poolId} />}
    >
      {children}
    </EditFormLoader>
  );
}

/** For the edit forms that also need the MFA and passkey configuration. */
export function OpenedPoolAndMfaSettings({
  poolId,
  children,
}: {
  poolId: string;
  children: (pool: UserPoolDetail, mfaConfig: MfaConfigDetail) => ReactNode;
}) {
  const mfaConfig = useMfaConfig(poolId);

  return (
    <OpenedPoolSettings poolId={poolId}>
      {(pool) => (
        <EditFormLoader query={mfaConfig} resourceLabel="MFA configuration">
          {(openedMfaConfig) => children(pool, openedMfaConfig)}
        </EditFormLoader>
      )}
    </OpenedPoolSettings>
  );
}
