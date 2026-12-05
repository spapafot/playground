import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const InstanceTypeListPage = lazy(async () => ({
  default: (await import('./InstanceTypeListPage')).InstanceTypeListPage,
}));

export const instanceTypesRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.instanceTypes,
    component: InstanceTypeListPage,
    pageTitle: () => 'Instance types',
    breadcrumbs: () => [{ text: 'Instance types', href: ec2Paths.instanceTypes }],
  },
];
