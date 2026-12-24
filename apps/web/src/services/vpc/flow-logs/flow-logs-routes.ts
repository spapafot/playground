import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { VPC_SEARCH_PARAMS, vpcPaths } from '../vpc-paths';

const CreateFlowLogPage = lazy(async () => ({
  default: (await import('./CreateFlowLogPage')).CreateFlowLogPage,
}));

const CREATE_TITLE = 'Create flow log';

/** The VPCs or subnets of ?resourceIds=. */
export function readResourceIds(searchParams: URLSearchParams): string[] {
  const ids = (searchParams.get(VPC_SEARCH_PARAMS.resourceIds) ?? '').split(',');
  return [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
}

export function isSubnetId(resourceId: string | undefined): boolean {
  return resourceId?.startsWith('subnet-') ?? false;
}

/** The list the resources are on, and the details page of a single one. */
function resourceCrumbs(resourceIds: readonly string[]): Breadcrumb[] {
  const [firstId] = resourceIds;
  const isSubnet = isSubnetId(firstId);
  const listCrumb = isSubnet
    ? { text: 'Subnets', href: vpcPaths.subnets }
    : { text: 'Your VPCs', href: vpcPaths.vpcs };
  if (!firstId || resourceIds.length > 1) return [listCrumb];
  const href = isSubnet ? vpcPaths.subnet(firstId) : vpcPaths.vpc(firstId);
  return [listCrumb, { text: firstId, href }];
}

export const flowLogsRoutes: ServiceRoute[] = [
  {
    path: vpcPaths.createFlowLogPattern,
    component: CreateFlowLogPage,
    pageTitle: () => CREATE_TITLE,
    breadcrumbs: (_params, searchParams) => {
      const resourceIds = readResourceIds(searchParams);
      return [
        ...resourceCrumbs(resourceIds),
        { text: CREATE_TITLE, href: vpcPaths.createFlowLog(resourceIds) },
      ];
    },
    closesNavigation: true,
  },
];
