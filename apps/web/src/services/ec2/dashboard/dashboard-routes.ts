import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const Ec2DashboardPage = lazy(async () => ({
  default: (await import('./Ec2DashboardPage')).Ec2DashboardPage,
}));

export const dashboardRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.dashboard,
    component: Ec2DashboardPage,
    pageTitle: () => 'Dashboard',
    breadcrumbs: () => [{ text: 'Dashboard', href: ec2Paths.dashboard }],
  },
];
