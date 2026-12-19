import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';

const UsagePlansPage = lazy(async () => ({
  default: (await import('./UsagePlansPage')).UsagePlansPage,
}));
const CreateUsagePlanPage = lazy(async () => ({
  default: (await import('./CreateUsagePlanPage')).CreateUsagePlanPage,
}));
const UsagePlanDetailPage = lazy(async () => ({
  default: (await import('./UsagePlanDetailPage')).UsagePlanDetailPage,
}));
const EditUsagePlanPage = lazy(async () => ({
  default: (await import('./EditUsagePlanPage')).EditUsagePlanPage,
}));

export const USAGE_PLANS_TITLE = 'Usage plans';
const USAGE_PLANS_BREADCRUMB: Breadcrumb = {
  text: USAGE_PLANS_TITLE,
  href: apigatewayPaths.usagePlans,
};

function planBreadcrumb(usagePlanId: string): Breadcrumb {
  return { text: usagePlanId, href: apigatewayPaths.usagePlan(usagePlanId) };
}

export const USAGE_PLAN_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.usagePlans,
    component: UsagePlansPage,
    pageTitle: () => USAGE_PLANS_TITLE,
    breadcrumbs: () => [USAGE_PLANS_BREADCRUMB],
  },
  {
    path: apigatewayPaths.createUsagePlan,
    component: CreateUsagePlanPage,
    pageTitle: () => `Create usage plan | ${USAGE_PLANS_TITLE}`,
    breadcrumbs: () => [
      USAGE_PLANS_BREADCRUMB,
      { text: 'Create usage plan', href: apigatewayPaths.createUsagePlan },
    ],
    closesNavigation: true,
  },
  {
    path: apigatewayPaths.editUsagePlanPattern,
    component: EditUsagePlanPage,
    pageTitle: (params) => `Edit | ${params.usagePlanId ?? ''} | ${USAGE_PLANS_TITLE}`,
    breadcrumbs: (params) => [
      USAGE_PLANS_BREADCRUMB,
      planBreadcrumb(params.usagePlanId ?? ''),
      { text: 'Edit', href: apigatewayPaths.editUsagePlan(params.usagePlanId ?? '') },
    ],
    closesNavigation: true,
  },
  {
    path: apigatewayPaths.usagePlanPattern,
    component: UsagePlanDetailPage,
    pageTitle: (params) => `${params.usagePlanId ?? ''} | ${USAGE_PLANS_TITLE}`,
    breadcrumbs: (params) => [USAGE_PLANS_BREADCRUMB, planBreadcrumb(params.usagePlanId ?? '')],
  },
];
