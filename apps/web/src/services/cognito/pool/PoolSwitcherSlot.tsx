import { lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';

import { findPoolIdInPath } from './pool-navigation-model';

const PoolSwitcher = lazy(async () => ({
  default: (await import('./PoolSwitcher')).PoolSwitcher,
}));

/** Only the pages of one pool have the switcher; it loads with them rather than with the shell. */
export function PoolSwitcherSlot() {
  const { pathname } = useLocation();
  const poolId = findPoolIdInPath(pathname);
  if (poolId === null) return null;
  return (
    <Suspense fallback={null}>
      <PoolSwitcher poolId={poolId} />
    </Suspense>
  );
}
