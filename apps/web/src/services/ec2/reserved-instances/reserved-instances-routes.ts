import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { reservedInstancesPaths } from './reserved-instances-paths';

const ReservedInstancesListPage = lazy(async () => ({
  default: (await import('./ReservedInstancesListPage')).ReservedInstancesListPage,
}));

export const reservedInstancesRoutes: ServiceRoute[] = [
  {
    path: reservedInstancesPaths.list,
    component: ReservedInstancesListPage,
    pageTitle: () => 'Reserved Instances',
    breadcrumbs: () => [{ text: 'Reserved Instances', href: reservedInstancesPaths.list }],
  },
];
