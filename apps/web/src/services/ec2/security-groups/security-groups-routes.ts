import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';
import { STALE_RULES_PATH, STALE_RULES_VPC_PARAM } from './security-group-paths';

const SecurityGroupListPage = lazy(async () => ({
  default: (await import('./SecurityGroupListPage')).SecurityGroupListPage,
}));
const CreateSecurityGroupPage = lazy(async () => ({
  default: (await import('./CreateSecurityGroupPage')).CreateSecurityGroupPage,
}));
const ManageStaleRulesPage = lazy(async () => ({
  default: (await import('./ManageStaleRulesPage')).ManageStaleRulesPage,
}));
const SecurityGroupDetailPage = lazy(async () => ({
  default: (await import('./SecurityGroupDetailPage')).SecurityGroupDetailPage,
}));
const EditInboundRulesPage = lazy(async () => ({
  default: (await import('./EditInboundRulesPage')).EditInboundRulesPage,
}));
const EditOutboundRulesPage = lazy(async () => ({
  default: (await import('./EditOutboundRulesPage')).EditOutboundRulesPage,
}));

const SECURITY_GROUPS_BREADCRUMB: Breadcrumb = {
  text: 'Security Groups',
  href: ec2Paths.securityGroups,
};

function groupIdOf(params: RouteParams): string {
  return params.groupId ?? '';
}

// Static segments such as "create" come before the routes with a parameter.
export const securityGroupsRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.securityGroups,
    component: SecurityGroupListPage,
    pageTitle: () => 'Security Groups',
    breadcrumbs: () => [SECURITY_GROUPS_BREADCRUMB],
  },
  {
    path: ec2Paths.createSecurityGroup,
    component: CreateSecurityGroupPage,
    pageTitle: () => 'Create security group',
    breadcrumbs: () => [
      SECURITY_GROUPS_BREADCRUMB,
      { text: 'Create security group', href: ec2Paths.createSecurityGroup },
    ],
    closesNavigation: true,
  },
  {
    path: STALE_RULES_PATH,
    component: ManageStaleRulesPage,
    pageTitle: () => 'Manage stale rules',
    breadcrumbs: () => [
      SECURITY_GROUPS_BREADCRUMB,
      { text: 'Manage stale rules', href: STALE_RULES_PATH },
    ],
    closesNavigation: true,
    innerParams: [STALE_RULES_VPC_PARAM],
  },
  {
    path: ec2Paths.securityGroupPattern,
    component: SecurityGroupDetailPage,
    pageTitle: groupIdOf,
    breadcrumbs: (params) => [
      SECURITY_GROUPS_BREADCRUMB,
      { text: groupIdOf(params), href: ec2Paths.securityGroup(groupIdOf(params)) },
    ],
  },
  {
    path: ec2Paths.editInboundRulesPattern,
    component: EditInboundRulesPage,
    pageTitle: () => 'Edit inbound rules',
    breadcrumbs: (params) => [
      SECURITY_GROUPS_BREADCRUMB,
      { text: groupIdOf(params), href: ec2Paths.securityGroup(groupIdOf(params)) },
      { text: 'Edit inbound rules', href: ec2Paths.editInboundRules(groupIdOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: ec2Paths.editOutboundRulesPattern,
    component: EditOutboundRulesPage,
    pageTitle: () => 'Edit outbound rules',
    breadcrumbs: (params) => [
      SECURITY_GROUPS_BREADCRUMB,
      { text: groupIdOf(params), href: ec2Paths.securityGroup(groupIdOf(params)) },
      { text: 'Edit outbound rules', href: ec2Paths.editOutboundRules(groupIdOf(params)) },
    ],
    closesNavigation: true,
  },
];
