import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { vpcPaths } from '../vpc-paths';

const VpcDashboardPage = lazy(async () => ({
  default: (await import('./VpcDashboardPage')).VpcDashboardPage,
}));

export const dashboardRoutes: ServiceRoute[] = [
  {
    path: vpcPaths.dashboard,
    component: VpcDashboardPage,
    // The console's document title for the dashboard is "Home"
    pageTitle: () => 'Home',
    breadcrumbs: () => [{ text: 'VPC dashboard', href: vpcPaths.dashboard }],
  },
];
