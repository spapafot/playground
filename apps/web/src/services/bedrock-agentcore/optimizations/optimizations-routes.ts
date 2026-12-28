import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { agentCorePaths } from '../agentcore-paths';
import { agentCorePageRoute } from '../agentcore-route-helpers';
import { AbTestBreadcrumbs } from './AbTestBreadcrumbs';
import { optimizationsPaths } from './optimizations-paths';

const OptimizationsPage = lazy(async () => ({
  default: (await import('./OptimizationsPage')).OptimizationsPage,
}));
const CreateAbTestPage = lazy(async () => ({
  default: (await import('./CreateAbTestPage')).CreateAbTestPage,
}));
const EditAbTestPage = lazy(async () => ({
  default: (await import('./EditAbTestPage')).EditAbTestPage,
}));
const AbTestDetailsPage = lazy(async () => ({
  default: (await import('./AbTestDetailsPage')).AbTestDetailsPage,
}));

const TITLE = 'Optimizations';
const CREATE_TITLE = 'Create A/B test';
const OPTIMIZATIONS_CRUMB: Breadcrumb = { text: TITLE, href: agentCorePaths.optimizations };
// The console has a tab of this name on the page of the optimizations
const AB_TESTS_CRUMB: Breadcrumb = { text: 'A/B Tests', href: agentCorePaths.optimizations };

const abTestId = (params: RouteParams) => params.abTestId ?? '';

function abTestCrumbs(params: RouteParams): Breadcrumb[] {
  const id = abTestId(params);
  return [OPTIMIZATIONS_CRUMB, { text: id, href: optimizationsPaths.abTest(id) }];
}

/** Static segments ("create") come before the parameter routes. */
export const optimizationsRoutes: ServiceRoute[] = [
  agentCorePageRoute({
    path: agentCorePaths.optimizations,
    component: OptimizationsPage,
    title: TITLE,
  }),
  {
    path: optimizationsPaths.createAbTest,
    component: CreateAbTestPage,
    pageTitle: () => CREATE_TITLE,
    breadcrumbs: () => [
      OPTIMIZATIONS_CRUMB,
      AB_TESTS_CRUMB,
      { text: CREATE_TITLE, href: optimizationsPaths.createAbTest },
    ],
    closesNavigation: true,
  },
  {
    path: optimizationsPaths.editAbTestPattern,
    component: EditAbTestPage,
    pageTitle: (params) => `Edit ${abTestId(params)}`,
    breadcrumbs: (params) => [
      ...abTestCrumbs(params),
      { text: 'Edit', href: optimizationsPaths.editAbTest(abTestId(params)) },
    ],
    breadcrumbGroup: AbTestBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: optimizationsPaths.abTestPattern,
    component: AbTestDetailsPage,
    pageTitle: abTestId,
    breadcrumbs: abTestCrumbs,
    breadcrumbGroup: AbTestBreadcrumbs,
  },
];
