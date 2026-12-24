import type { Breadcrumb, RouteChromeProps } from '../../types';
import { identityPoolsPaths } from './identity-pools-paths';
import { useIdentityPool } from './identity-pools-queries';

/** Shows the pool's name in place of its ID once it is loaded. */
export function IdentityPoolBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const id = params.identityPoolId ?? '';
  const { data: pool } = useIdentityPool(id);
  const poolHref = identityPoolsPaths.pool(id);
  return render(
    defaultItems.map((item) =>
      pool && item.href === poolHref ? { ...item, text: pool.name } : item,
    ),
  );
}
