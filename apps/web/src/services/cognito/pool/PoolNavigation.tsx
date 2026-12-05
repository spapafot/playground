import Badge from '@cloudscape-design/components/badge';
import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';
import { Navigate, useParams } from 'react-router-dom';

import type { Breadcrumb, RouteChromeProps } from '../../types';
import { cognitoPaths } from '../cognito-paths';
import { useUserPool } from '../cognito-queries';
import { buildPoolNavItems, withPoolNameCrumb } from './pool-navigation-model';

type NavigationProps = RouteChromeProps<SideNavigationProps.Item>;
type BreadcrumbsProps = RouteChromeProps<Breadcrumb>;

const NEW_BADGE = <Badge color="blue">New</Badge>;

export function PoolNavigation({ params, render }: NavigationProps) {
  const poolId = params.poolId ?? '';
  const { data: pool } = useUserPool(poolId);
  return render(buildPoolNavItems(poolId, pool?.name, NEW_BADGE));
}

export function PoolBreadcrumbs({ params, defaultItems, render }: BreadcrumbsProps) {
  const poolId = params.poolId ?? '';
  const { data: pool } = useUserPool(poolId);
  return render(withPoolNameCrumb(defaultItems, pool?.name));
}

/** /cognito/user-pools/<id> has no page of its own; the console opens the overview. */
export function PoolRedirectPage() {
  const { poolId = '' } = useParams();
  return <Navigate to={cognitoPaths.section(poolId, 'overview')} replace />;
}
