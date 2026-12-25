import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { agentCorePageRoute } from '../agentcore-route-helpers';
import { policyPaths } from './policy-paths';
import { PolicyBreadcrumbs, PolicyEngineBreadcrumbs } from './PolicyBreadcrumbs';

const PolicyPage = lazy(async () => ({ default: (await import('./PolicyPage')).PolicyPage }));
const CreatePolicyEnginePage = lazy(async () => ({
  default: (await import('./CreatePolicyEnginePage')).CreatePolicyEnginePage,
}));
const PolicyEngineDetailsPage = lazy(async () => ({
  default: (await import('./PolicyEngineDetailsPage')).PolicyEngineDetailsPage,
}));
const CreatePolicyPage = lazy(async () => ({
  default: (await import('./CreatePolicyPage')).CreatePolicyPage,
}));
const PolicyDetailsPage = lazy(async () => ({
  default: (await import('./PolicyDetailsPage')).PolicyDetailsPage,
}));
const EditPolicyPage = lazy(async () => ({
  default: (await import('./EditPolicyPage')).EditPolicyPage,
}));

const POLICY_CRUMB: Breadcrumb = { text: 'Policy', href: policyPaths.list };
const CREATE_ENGINE_TITLE = 'Create policy engine';
const CREATE_POLICY_TITLE = 'Create policy';

const engineIdOf = (params: RouteParams) => params.policyEngineId ?? '';
const policyIdOf = (params: RouteParams) => params.policyId ?? '';

function engineCrumbs(params: RouteParams): Breadcrumb[] {
  const id = engineIdOf(params);
  return [POLICY_CRUMB, { text: id, href: policyPaths.engine(id) }];
}

function policyCrumbs(params: RouteParams): Breadcrumb[] {
  const id = policyIdOf(params);
  return [...engineCrumbs(params), { text: id, href: policyPaths.policy(engineIdOf(params), id) }];
}

/** Static segments ("create") come before the parameter routes. */
export const policyRoutes: ServiceRoute[] = [
  agentCorePageRoute({ path: policyPaths.list, component: PolicyPage, title: 'Policy' }),
  {
    path: policyPaths.createEngine,
    component: CreatePolicyEnginePage,
    pageTitle: () => CREATE_ENGINE_TITLE,
    breadcrumbs: () => [
      POLICY_CRUMB,
      { text: CREATE_ENGINE_TITLE, href: policyPaths.createEngine },
    ],
    closesNavigation: true,
  },
  {
    path: policyPaths.enginePattern,
    component: PolicyEngineDetailsPage,
    pageTitle: engineIdOf,
    breadcrumbs: engineCrumbs,
    breadcrumbGroup: PolicyEngineBreadcrumbs,
  },
  {
    path: policyPaths.createPolicyPattern,
    component: CreatePolicyPage,
    pageTitle: () => CREATE_POLICY_TITLE,
    breadcrumbs: (params) => [
      ...engineCrumbs(params),
      { text: CREATE_POLICY_TITLE, href: policyPaths.createPolicy(engineIdOf(params)) },
    ],
    breadcrumbGroup: PolicyEngineBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: policyPaths.editPolicyPattern,
    component: EditPolicyPage,
    pageTitle: (params) => `Edit ${policyIdOf(params)}`,
    breadcrumbs: (params) => [
      ...policyCrumbs(params),
      { text: 'Edit', href: policyPaths.editPolicy(engineIdOf(params), policyIdOf(params)) },
    ],
    breadcrumbGroup: PolicyBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: policyPaths.policyPattern,
    component: PolicyDetailsPage,
    pageTitle: policyIdOf,
    breadcrumbs: policyCrumbs,
    breadcrumbGroup: PolicyBreadcrumbs,
  },
];
