import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const AutoScalingGroupListPage = lazy(async () => ({
  default: (await import('./AutoScalingGroupListPage')).AutoScalingGroupListPage,
}));
const CreateAutoScalingGroupPage = lazy(async () => ({
  default: (await import('./CreateAutoScalingGroupPage')).CreateAutoScalingGroupPage,
}));
const AutoScalingGroupDetailPage = lazy(async () => ({
  default: (await import('./AutoScalingGroupDetailPage')).AutoScalingGroupDetailPage,
}));
const CreateScalingPolicyPage = lazy(async () => ({
  default: (await import('./CreateScalingPolicyPage')).CreateScalingPolicyPage,
}));

const AUTO_SCALING_GROUPS_BREADCRUMB: Breadcrumb = {
  text: 'Auto Scaling groups',
  href: ec2Paths.autoScalingGroups,
};
const CREATE_SCALING_POLICY_SUFFIX = '/scaling-policies/create';
const CREATE_SCALING_POLICY_TITLE = 'Create dynamic scaling policy';

/** "Create dynamic scaling policy" of the group's Automatic scaling tab. */
export function createScalingPolicyPath(autoScalingGroupName: string): string {
  return `${ec2Paths.autoScalingGroup(autoScalingGroupName)}${CREATE_SCALING_POLICY_SUFFIX}`;
}

function autoScalingGroupNameOf(params: RouteParams): string {
  return params.autoScalingGroupName ?? '';
}

function groupBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    AUTO_SCALING_GROUPS_BREADCRUMB,
    {
      text: autoScalingGroupNameOf(params),
      href: ec2Paths.autoScalingGroup(autoScalingGroupNameOf(params)),
    },
  ];
}

// Static segments such as "create" come before the routes with a parameter.
export const autoScalingGroupsRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.autoScalingGroups,
    component: AutoScalingGroupListPage,
    pageTitle: () => 'Auto Scaling groups',
    breadcrumbs: () => [AUTO_SCALING_GROUPS_BREADCRUMB],
  },
  {
    path: ec2Paths.createAutoScalingGroup,
    component: CreateAutoScalingGroupPage,
    pageTitle: () => 'Create Auto Scaling group',
    breadcrumbs: () => [
      AUTO_SCALING_GROUPS_BREADCRUMB,
      { text: 'Create Auto Scaling group', href: ec2Paths.createAutoScalingGroup },
    ],
    closesNavigation: true,
  },
  {
    path: `${ec2Paths.autoScalingGroupPattern}${CREATE_SCALING_POLICY_SUFFIX}`,
    component: CreateScalingPolicyPage,
    pageTitle: () => CREATE_SCALING_POLICY_TITLE,
    breadcrumbs: (params) => [
      ...groupBreadcrumbs(params),
      {
        text: CREATE_SCALING_POLICY_TITLE,
        href: createScalingPolicyPath(autoScalingGroupNameOf(params)),
      },
    ],
    closesNavigation: true,
  },
  {
    path: ec2Paths.autoScalingGroupPattern,
    component: AutoScalingGroupDetailPage,
    pageTitle: autoScalingGroupNameOf,
    breadcrumbs: groupBreadcrumbs,
  },
];
