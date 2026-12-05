import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { agentCorePageRoute } from '../agentcore-route-helpers';
import {
  BatchEvaluationBreadcrumbs,
  MemoryBreadcrumbs,
} from './components/IdentityMemoryBreadcrumbs';
import { identityMemoryPaths } from './identity-memory-paths';

const OutboundAuthPage = lazy(async () => ({
  default: (await import('./outbound-auth/OutboundAuthPage')).OutboundAuthPage,
}));
const AddOAuthClientPage = lazy(async () => ({
  default: (await import('./outbound-auth/AddOAuthClientPage')).AddOAuthClientPage,
}));
const OAuthClientDetailsPage = lazy(async () => ({
  default: (await import('./outbound-auth/OAuthClientDetailsPage')).OAuthClientDetailsPage,
}));
const EditOAuthClientPage = lazy(async () => ({
  default: (await import('./outbound-auth/EditOAuthClientPage')).EditOAuthClientPage,
}));
const MemoryPage = lazy(async () => ({
  default: (await import('./memory/MemoryPage')).MemoryPage,
}));
const CreateMemoryPage = lazy(async () => ({
  default: (await import('./memory/CreateMemoryPage')).CreateMemoryPage,
}));
const MemoryDetailsPage = lazy(async () => ({
  default: (await import('./memory/MemoryDetailsPage')).MemoryDetailsPage,
}));
const EditMemoryPage = lazy(async () => ({
  default: (await import('./memory/EditMemoryPage')).EditMemoryPage,
}));
const KnowledgeBasesPage = lazy(async () => ({
  default: (await import('./knowledge-bases/KnowledgeBasesPage')).KnowledgeBasesPage,
}));
const EvaluationsPage = lazy(async () => ({
  default: (await import('./evaluations/EvaluationsPage')).EvaluationsPage,
}));
const CreateBatchEvaluationPage = lazy(async () => ({
  default: (await import('./evaluations/CreateBatchEvaluationPage')).CreateBatchEvaluationPage,
}));
const BatchEvaluationDetailsPage = lazy(async () => ({
  default: (await import('./evaluations/BatchEvaluationDetailsPage')).BatchEvaluationDetailsPage,
}));

const OUTBOUND_AUTH_CRUMB: Breadcrumb = {
  text: 'Outbound Auth',
  href: identityMemoryPaths.outboundAuth,
};
const MEMORY_CRUMB: Breadcrumb = { text: 'Memory', href: identityMemoryPaths.memory };
const EVALUATIONS_CRUMB: Breadcrumb = {
  text: 'Evaluations',
  href: identityMemoryPaths.evaluations,
};

const ADD_OAUTH_CLIENT_TITLE = 'Add OAuth client';
const CREATE_MEMORY_TITLE = 'Create memory';
const CREATE_BATCH_EVALUATION_TITLE = 'Create batch evaluation';
const EDIT_TITLE = 'Edit';

function clientName(params: RouteParams): string {
  return params.clientName ?? '';
}

function memoryId(params: RouteParams): string {
  return params.memoryId ?? '';
}

function evaluationId(params: RouteParams): string {
  return params.evaluationId ?? '';
}

/** Form pages: crumbs after the list, the side navigation closed. */
function formRoute(options: {
  path: string;
  component: ServiceRoute['component'];
  title: (params: RouteParams) => string;
  breadcrumbs: (params: RouteParams) => Breadcrumb[];
  breadcrumbGroup?: ServiceRoute['breadcrumbGroup'];
}): ServiceRoute {
  return {
    path: options.path,
    component: options.component,
    pageTitle: options.title,
    breadcrumbs: options.breadcrumbs,
    breadcrumbGroup: options.breadcrumbGroup,
    closesNavigation: true,
  };
}

/**
 * Outbound Auth, Memory, Knowledge Bases (KB) and Evaluations. Static segments ("create") come
 * before the parameter routes.
 */
export const identityMemoryRoutes: ServiceRoute[] = [
  agentCorePageRoute({
    path: identityMemoryPaths.outboundAuth,
    component: OutboundAuthPage,
    title: 'Outbound Auth',
  }),
  formRoute({
    path: identityMemoryPaths.addOAuthClient,
    component: AddOAuthClientPage,
    title: () => ADD_OAUTH_CLIENT_TITLE,
    breadcrumbs: () => [
      OUTBOUND_AUTH_CRUMB,
      { text: ADD_OAUTH_CLIENT_TITLE, href: identityMemoryPaths.addOAuthClient },
    ],
  }),
  formRoute({
    path: identityMemoryPaths.editOAuthClientPattern,
    component: EditOAuthClientPage,
    title: (params) => `Edit ${clientName(params)}`,
    breadcrumbs: (params) => [
      OUTBOUND_AUTH_CRUMB,
      { text: clientName(params), href: identityMemoryPaths.oauthClient(clientName(params)) },
      { text: EDIT_TITLE, href: identityMemoryPaths.editOAuthClient(clientName(params)) },
    ],
  }),
  {
    path: identityMemoryPaths.oauthClientPattern,
    component: OAuthClientDetailsPage,
    pageTitle: clientName,
    breadcrumbs: (params) => [
      OUTBOUND_AUTH_CRUMB,
      { text: clientName(params), href: identityMemoryPaths.oauthClient(clientName(params)) },
    ],
  },
  agentCorePageRoute({
    path: identityMemoryPaths.memory,
    component: MemoryPage,
    title: 'Memory',
  }),
  formRoute({
    path: identityMemoryPaths.createMemory,
    component: CreateMemoryPage,
    title: () => CREATE_MEMORY_TITLE,
    breadcrumbs: () => [
      MEMORY_CRUMB,
      { text: CREATE_MEMORY_TITLE, href: identityMemoryPaths.createMemory },
    ],
  }),
  formRoute({
    path: identityMemoryPaths.editMemoryPattern,
    component: EditMemoryPage,
    title: (params) => `Edit ${memoryId(params)}`,
    breadcrumbs: (params) => [
      MEMORY_CRUMB,
      { text: memoryId(params), href: identityMemoryPaths.memoryDetails(memoryId(params)) },
      { text: EDIT_TITLE, href: identityMemoryPaths.editMemory(memoryId(params)) },
    ],
    breadcrumbGroup: MemoryBreadcrumbs,
  }),
  {
    path: identityMemoryPaths.memoryDetailsPattern,
    component: MemoryDetailsPage,
    pageTitle: memoryId,
    breadcrumbs: (params) => [
      MEMORY_CRUMB,
      { text: memoryId(params), href: identityMemoryPaths.memoryDetails(memoryId(params)) },
    ],
    breadcrumbGroup: MemoryBreadcrumbs,
  },
  agentCorePageRoute({
    path: identityMemoryPaths.knowledgeBases,
    component: KnowledgeBasesPage,
    title: 'Knowledge Bases (KB)',
  }),
  agentCorePageRoute({
    path: identityMemoryPaths.evaluations,
    component: EvaluationsPage,
    title: 'Evaluations',
  }),
  formRoute({
    path: identityMemoryPaths.createBatchEvaluation,
    component: CreateBatchEvaluationPage,
    title: () => CREATE_BATCH_EVALUATION_TITLE,
    breadcrumbs: () => [
      EVALUATIONS_CRUMB,
      { text: CREATE_BATCH_EVALUATION_TITLE, href: identityMemoryPaths.createBatchEvaluation },
    ],
  }),
  {
    path: identityMemoryPaths.batchEvaluationPattern,
    component: BatchEvaluationDetailsPage,
    pageTitle: evaluationId,
    breadcrumbs: (params) => [
      EVALUATIONS_CRUMB,
      {
        text: evaluationId(params),
        href: identityMemoryPaths.batchEvaluation(evaluationId(params)),
      },
    ],
    breadcrumbGroup: BatchEvaluationBreadcrumbs,
  },
];
