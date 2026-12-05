import type { ComponentType } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { PoolNotFoundState } from '../components/PoolNotFoundState';
import { isUserPoolId, useUserPool } from '../cognito-queries';

/**
 * Wraps a pool page so that a pool that does not exist (or an ID that cannot be one) shows the
 * same "User pool not found" state on every page, instead of each page's own errors. It reads
 * the pool query the side navigation already holds, and renders the page while it loads.
 */
export function withPoolGate(Page: ComponentType): ComponentType {
  function PoolGatedPage() {
    const { poolId = '' } = useParams();
    const { error } = useUserPool(poolId);
    if (!isUserPoolId(poolId) || (error && isNotFound(error))) {
      return <PoolNotFoundState poolId={poolId} />;
    }
    return <Page />;
  }
  PoolGatedPage.displayName = `PoolGate(${Page.displayName ?? Page.name ?? 'Page'})`;
  return PoolGatedPage;
}
