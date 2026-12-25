import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { bedrockPageRoute } from '../bedrock-route-helpers';
import { PolicyBreadcrumbs } from './automated-reasoning/PolicyBreadcrumbs';
import { GuardrailBreadcrumbs } from './guardrails/GuardrailBreadcrumbs';
import { safeguardsPaths } from './safeguards-paths';

const GuardrailsListPage = lazy(async () => ({
  default: (await import('./guardrails/GuardrailsListPage')).GuardrailsListPage,
}));
const CreateGuardrailPage = lazy(async () => ({
  default: (await import('./guardrails/CreateGuardrailPage')).CreateGuardrailPage,
}));
const GuardrailDetailsPage = lazy(async () => ({
  default: (await import('./guardrails/GuardrailDetailsPage')).GuardrailDetailsPage,
}));
const EditGuardrailPage = lazy(async () => ({
  default: (await import('./guardrails/EditGuardrailPage')).EditGuardrailPage,
}));
const PoliciesListPage = lazy(async () => ({
  default: (await import('./automated-reasoning/PoliciesListPage')).PoliciesListPage,
}));
const CreatePolicyPage = lazy(async () => ({
  default: (await import('./automated-reasoning/CreatePolicyPage')).CreatePolicyPage,
}));
const PolicyDetailsPage = lazy(async () => ({
  default: (await import('./automated-reasoning/PolicyDetailsPage')).PolicyDetailsPage,
}));
const BuildResultsPage = lazy(async () => ({
  default: (await import('./automated-reasoning/BuildResultsPage')).BuildResultsPage,
}));
const PolicyTestsPage = lazy(async () => ({
  default: (await import('./automated-reasoning/tests/PolicyTestsPage')).PolicyTestsPage,
}));
const EditPolicyPage = lazy(async () => ({
  default: (await import('./automated-reasoning/EditPolicyPage')).EditPolicyPage,
}));

const GUARDRAILS_TITLE = 'Guardrails';
// The console's document title of the create wizard
const CREATE_GUARDRAIL_TITLE = 'Create Guardrails';
const CREATE_GUARDRAIL_CRUMB = 'Create guardrail';
const POLICIES_TITLE = 'Automated Reasoning';
const CREATE_POLICY_TITLE = 'Create policy';
const TESTS_TITLE = 'Tests';
const EDIT_TITLE = 'Edit';
const GUARDRAILS_CRUMB: Breadcrumb = { text: GUARDRAILS_TITLE, href: safeguardsPaths.guardrails };
const POLICIES_CRUMB: Breadcrumb = { text: POLICIES_TITLE, href: safeguardsPaths.policies };

function guardrailIdOf(params: RouteParams): string {
  return params.guardrailId ?? '';
}

function policyIdOf(params: RouteParams): string {
  return params.policyId ?? '';
}

/** "Guardrails" > the guardrail (its id until GuardrailBreadcrumbs swaps in the name). */
function guardrailCrumbs(params: RouteParams): Breadcrumb[] {
  const guardrailId = guardrailIdOf(params);
  return [GUARDRAILS_CRUMB, { text: guardrailId, href: safeguardsPaths.guardrail(guardrailId) }];
}

function buildIdOf(params: RouteParams): string {
  return params.buildWorkflowId ?? '';
}

/** "Automated Reasoning" > the policy (its id until PolicyBreadcrumbs swaps in the name). */
function policyCrumbs(params: RouteParams): Breadcrumb[] {
  const policyId = policyIdOf(params);
  return [POLICIES_CRUMB, { text: policyId, href: safeguardsPaths.policy(policyId) }];
}

/** Static segments come before the :guardrailId and :policyId params. */
export const safeguardsRoutes: ServiceRoute[] = [
  bedrockPageRoute({
    path: safeguardsPaths.guardrails,
    component: GuardrailsListPage,
    title: GUARDRAILS_TITLE,
  }),
  {
    path: safeguardsPaths.createGuardrail,
    component: CreateGuardrailPage,
    pageTitle: () => CREATE_GUARDRAIL_TITLE,
    breadcrumbs: () => [
      GUARDRAILS_CRUMB,
      { text: CREATE_GUARDRAIL_CRUMB, href: safeguardsPaths.createGuardrail },
    ],
    closesNavigation: true,
  },
  {
    path: safeguardsPaths.guardrailPattern,
    component: GuardrailDetailsPage,
    pageTitle: (params) => `${guardrailIdOf(params)} | ${GUARDRAILS_TITLE}`,
    breadcrumbs: guardrailCrumbs,
    breadcrumbGroup: GuardrailBreadcrumbs,
  },
  {
    path: safeguardsPaths.editGuardrailPattern,
    component: EditGuardrailPage,
    pageTitle: (params) => `${EDIT_TITLE} | ${guardrailIdOf(params)} | ${GUARDRAILS_TITLE}`,
    breadcrumbs: (params) => [
      ...guardrailCrumbs(params),
      { text: EDIT_TITLE, href: safeguardsPaths.editGuardrail(guardrailIdOf(params)) },
    ],
    breadcrumbGroup: GuardrailBreadcrumbs,
    closesNavigation: true,
  },
  bedrockPageRoute({
    path: safeguardsPaths.policies,
    component: PoliciesListPage,
    title: POLICIES_TITLE,
  }),
  {
    path: safeguardsPaths.createPolicy,
    component: CreatePolicyPage,
    pageTitle: () => CREATE_POLICY_TITLE,
    breadcrumbs: () => [
      POLICIES_CRUMB,
      { text: CREATE_POLICY_TITLE, href: safeguardsPaths.createPolicy },
    ],
    closesNavigation: true,
  },
  {
    path: safeguardsPaths.policyPattern,
    component: PolicyDetailsPage,
    pageTitle: (params) => `${policyIdOf(params)} | ${POLICIES_TITLE}`,
    breadcrumbs: policyCrumbs,
    breadcrumbGroup: PolicyBreadcrumbs,
  },
  {
    path: safeguardsPaths.policyTestsPattern,
    component: PolicyTestsPage,
    pageTitle: (params) => `${TESTS_TITLE} | ${policyIdOf(params)} | ${POLICIES_TITLE}`,
    breadcrumbs: (params) => [
      ...policyCrumbs(params),
      { text: TESTS_TITLE, href: safeguardsPaths.policyTests(policyIdOf(params)) },
    ],
    breadcrumbGroup: PolicyBreadcrumbs,
  },
  {
    path: safeguardsPaths.policyBuildPattern,
    component: BuildResultsPage,
    pageTitle: (params) => `Build ${buildIdOf(params)} | ${POLICIES_TITLE}`,
    breadcrumbs: (params) => [
      ...policyCrumbs(params),
      {
        text: `Build ${buildIdOf(params)}`,
        href: safeguardsPaths.policyBuild(policyIdOf(params), buildIdOf(params)),
      },
    ],
    breadcrumbGroup: PolicyBreadcrumbs,
  },
  {
    path: safeguardsPaths.editPolicyPattern,
    component: EditPolicyPage,
    pageTitle: (params) => `${EDIT_TITLE} | ${policyIdOf(params)} | ${POLICIES_TITLE}`,
    breadcrumbs: (params) => [
      ...policyCrumbs(params),
      { text: EDIT_TITLE, href: safeguardsPaths.editPolicy(policyIdOf(params)) },
    ],
    breadcrumbGroup: PolicyBreadcrumbs,
    closesNavigation: true,
  },
];
