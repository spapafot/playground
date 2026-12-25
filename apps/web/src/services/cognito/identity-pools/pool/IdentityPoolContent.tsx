import type { ReactNode } from 'react';

import { isNotFound } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { cognitoPaths } from '../../cognito-paths';
import { EditFormLoader } from '../../EditFormLoader';
import type { ConnectedProvider, IdentityPoolDetail } from '../identity-pool-types';
import { identityPoolsPaths } from '../identity-pools-paths';
import { isIdentityPoolId, useIdentityPool } from '../identity-pools-queries';

function IdentityPoolNotFound({ id }: { id: string }) {
  return (
    <NotFoundState
      title="Identity pool not found"
      message={`The identity pool ${id} does not exist.`}
      backHref={cognitoPaths.identityPools}
      backText="Go to identity pools"
    />
  );
}

interface IdentityPoolContentProps {
  id: string;
  children: (pool: IdentityPoolDetail) => ReactNode;
}

/** The pool's loading, not-found and error states. For an edit form, see OpenedIdentityPool. */
export function IdentityPoolContent({ id, children }: IdentityPoolContentProps) {
  const { data: pool, error, refetch } = useIdentityPool(id);
  if (!isIdentityPoolId(id) || isNotFound(error)) return <IdentityPoolNotFound id={id} />;
  if (pool) return <>{children(pool)}</>;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="identity pool"
        onRetry={() => void refetch()}
      />
    );
  }
  return <LoadingState text="Loading identity pool" />;
}

export function OpenedIdentityPool({ id, children }: IdentityPoolContentProps) {
  const query = useIdentityPool(id);
  if (!isIdentityPoolId(id)) return <IdentityPoolNotFound id={id} />;
  return (
    <EditFormLoader
      query={query}
      resourceLabel="identity pool"
      notFound={<IdentityPoolNotFound id={id} />}
    >
      {children}
    </EditFormLoader>
  );
}

/** The provider of the page's address, or that the pool does not have it. */
export function ProviderContent({
  pool,
  providerKey,
  children,
}: {
  pool: IdentityPoolDetail;
  providerKey: string;
  children: (provider: ConnectedProvider) => ReactNode;
}) {
  const provider = pool.providers.find((candidate) => candidate.key === providerKey);
  if (provider) return <>{children(provider)}</>;
  return (
    <NotFoundState
      title="Identity provider not found"
      message={`The identity pool ${pool.name} has no identity provider ${providerKey}.`}
      backHref={identityPoolsPaths.pool(pool.id)}
      backText="Go to the identity pool"
    />
  );
}
