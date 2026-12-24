import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { vpcPaths } from '../vpc-paths';
import { readResourceIds, resourceKindOf } from './flow-log-resources';

const CreateFlowLogPage = lazy(async () => ({
  default: (await import('./CreateFlowLogPage')).CreateFlowLogPage,
}));

const CREATE_TITLE = 'Create flow log';

/** The list the resources are on, and the details page of a single one. */
function resourceCrumbs(resourceIds: readonly string[]): Breadcrumb[] {
  const [firstId] = resourceIds;
  const kind = resourceKindOf(resourceIds);
  const listCrumb = { text: kind.listTitle, href: kind.listPath };
  if (!firstId || resourceIds.length > 1) return [listCrumb];
  return [listCrumb, { text: firstId, href: kind.detailPath(firstId) }];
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
