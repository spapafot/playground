import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const RecycleBinPage = lazy(async () => ({
  default: (await import('./RecycleBinPage')).RecycleBinPage,
}));
const CreateRetentionRulePage = lazy(async () => ({
  default: (await import('./RetentionRuleFormPages')).CreateRetentionRulePage,
}));
const EditRetentionRulePage = lazy(async () => ({
  default: (await import('./RetentionRuleFormPages')).EditRetentionRulePage,
}));
const RetentionRuleDetailPage = lazy(async () => ({
  default: (await import('./RetentionRuleDetailPage')).RetentionRuleDetailPage,
}));

const RECYCLE_BIN_BREADCRUMB: Breadcrumb = { text: 'Recycle Bin', href: ec2Paths.recycleBin };
const RETENTION_RULES_BREADCRUMB: Breadcrumb = {
  text: 'Retention rules',
  href: ec2Paths.retentionRules,
};

function ruleIdOf(params: RouteParams): string {
  return params.ruleId ?? '';
}

function ruleBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    RECYCLE_BIN_BREADCRUMB,
    RETENTION_RULES_BREADCRUMB,
    { text: ruleIdOf(params), href: ec2Paths.retentionRule(ruleIdOf(params)) },
  ];
}

// Static segments such as "create" come before the routes with a parameter.
export const recycleBinRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.recycleBin,
    component: RecycleBinPage,
    pageTitle: () => 'Recycle Bin',
    breadcrumbs: () => [RECYCLE_BIN_BREADCRUMB],
  },
  {
    path: ec2Paths.createRetentionRule,
    component: CreateRetentionRulePage,
    pageTitle: () => 'Create retention rule',
    breadcrumbs: () => [
      RECYCLE_BIN_BREADCRUMB,
      RETENTION_RULES_BREADCRUMB,
      { text: 'Create retention rule', href: ec2Paths.createRetentionRule },
    ],
    closesNavigation: true,
  },
  {
    path: ec2Paths.editRetentionRulePattern,
    component: EditRetentionRulePage,
    pageTitle: () => 'Edit retention rule',
    breadcrumbs: (params) => [
      ...ruleBreadcrumbs(params),
      { text: 'Edit retention rule', href: ec2Paths.editRetentionRule(ruleIdOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: ec2Paths.retentionRulePattern,
    component: RetentionRuleDetailPage,
    pageTitle: ruleIdOf,
    breadcrumbs: ruleBreadcrumbs,
  },
];
