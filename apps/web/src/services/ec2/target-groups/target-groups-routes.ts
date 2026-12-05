import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const TargetGroupListPage = lazy(async () => ({
  default: (await import('./TargetGroupListPage')).TargetGroupListPage,
}));
const CreateTargetGroupPage = lazy(async () => ({
  default: (await import('./CreateTargetGroupPage')).CreateTargetGroupPage,
}));
const TargetGroupDetailPage = lazy(async () => ({
  default: (await import('./TargetGroupDetailPage')).TargetGroupDetailPage,
}));

const TARGET_GROUPS_BREADCRUMB: Breadcrumb = { text: 'Target groups', href: ec2Paths.targetGroups };

function targetGroupNameOf(params: RouteParams): string {
  return params.targetGroupName ?? '';
}

// Static segments such as "create" come before the routes with a parameter.
export const targetGroupsRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.targetGroups,
    component: TargetGroupListPage,
    pageTitle: () => 'Target groups',
    breadcrumbs: () => [TARGET_GROUPS_BREADCRUMB],
  },
  {
    path: ec2Paths.createTargetGroup,
    component: CreateTargetGroupPage,
    pageTitle: () => 'Create target group',
    breadcrumbs: () => [
      TARGET_GROUPS_BREADCRUMB,
      { text: 'Create target group', href: ec2Paths.createTargetGroup },
    ],
    closesNavigation: true,
  },
  {
    path: ec2Paths.targetGroupPattern,
    component: TargetGroupDetailPage,
    pageTitle: targetGroupNameOf,
    breadcrumbs: (params) => [
      TARGET_GROUPS_BREADCRUMB,
      { text: targetGroupNameOf(params), href: ec2Paths.targetGroup(targetGroupNameOf(params)) },
    ],
  },
];
