import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { VPC_SEARCH_PARAMS, vpcPaths } from '../vpc-paths';
import { VPCS_BREADCRUMB } from '../vpcs/vpcs-routes';

const CreateVpcPage = lazy(async () => ({
  default: (await import('./CreateVpcPage')).CreateVpcPage,
}));
const CreateVpcWorkflowPage = lazy(async () => ({
  default: (await import('./CreateVpcWorkflowPage')).CreateVpcWorkflowPage,
}));

const CREATE_VPC_BREADCRUMB: Breadcrumb = { text: 'Create VPC', href: vpcPaths.createVpcPattern };

// Registered before vpcsRoutes: /vpc/vpcs/create would otherwise match /vpc/vpcs/:vpcId.
export const createVpcRoutes: ServiceRoute[] = [
  {
    path: vpcPaths.createVpcPattern,
    component: CreateVpcPage,
    pageTitle: () => 'Create VPC',
    breadcrumbs: () => [VPCS_BREADCRUMB, CREATE_VPC_BREADCRUMB],
    closesNavigation: true,
    innerParams: [VPC_SEARCH_PARAMS.mode],
  },
  {
    path: vpcPaths.createVpcWorkflow,
    component: CreateVpcWorkflowPage,
    pageTitle: () => 'Create VPC workflow',
    breadcrumbs: () => [
      VPCS_BREADCRUMB,
      CREATE_VPC_BREADCRUMB,
      { text: 'Create VPC workflow', href: vpcPaths.createVpcWorkflow },
    ],
    closesNavigation: true,
  },
];
