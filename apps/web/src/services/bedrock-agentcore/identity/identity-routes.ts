import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { identityPaths } from './identity-paths';

const AddApiKeyPage = lazy(async () => ({
  default: (await import('./AddApiKeyPage')).AddApiKeyPage,
}));
const EditApiKeyPage = lazy(async () => ({
  default: (await import('./EditApiKeyPage')).EditApiKeyPage,
}));
const ApiKeyDetailsPage = lazy(async () => ({
  default: (await import('./ApiKeyDetailsPage')).ApiKeyDetailsPage,
}));
const CreateWorkloadIdentityPage = lazy(async () => ({
  default: (await import('./CreateWorkloadIdentityPage')).CreateWorkloadIdentityPage,
}));
const WorkloadIdentityDetailsPage = lazy(async () => ({
  default: (await import('./WorkloadIdentityDetailsPage')).WorkloadIdentityDetailsPage,
}));

const OUTBOUND_AUTH_CRUMB: Breadcrumb = {
  text: 'Outbound Auth',
  href: identityPaths.outboundAuth,
};
const ADD_API_KEY_TITLE = 'Add API key';
const CREATE_IDENTITY_TITLE = 'Create workload identity';

function apiKeyName(params: RouteParams): string {
  return params.apiKeyName ?? '';
}

function identityName(params: RouteParams): string {
  return params.identityName ?? '';
}

/** Static segments ("create") come before the parameter routes. */
export const identityRoutes: ServiceRoute[] = [
  {
    path: identityPaths.addApiKey,
    component: AddApiKeyPage,
    pageTitle: () => ADD_API_KEY_TITLE,
    breadcrumbs: () => [
      OUTBOUND_AUTH_CRUMB,
      { text: ADD_API_KEY_TITLE, href: identityPaths.addApiKey },
    ],
    closesNavigation: true,
  },
  {
    path: identityPaths.editApiKeyPattern,
    component: EditApiKeyPage,
    pageTitle: (params) => `Edit ${apiKeyName(params)}`,
    breadcrumbs: (params) => [
      OUTBOUND_AUTH_CRUMB,
      { text: apiKeyName(params), href: identityPaths.apiKey(apiKeyName(params)) },
      { text: 'Edit', href: identityPaths.editApiKey(apiKeyName(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: identityPaths.apiKeyPattern,
    component: ApiKeyDetailsPage,
    pageTitle: apiKeyName,
    breadcrumbs: (params) => [
      OUTBOUND_AUTH_CRUMB,
      { text: apiKeyName(params), href: identityPaths.apiKey(apiKeyName(params)) },
    ],
  },
  {
    path: identityPaths.createWorkloadIdentity,
    component: CreateWorkloadIdentityPage,
    pageTitle: () => CREATE_IDENTITY_TITLE,
    breadcrumbs: () => [
      OUTBOUND_AUTH_CRUMB,
      { text: CREATE_IDENTITY_TITLE, href: identityPaths.createWorkloadIdentity },
    ],
    closesNavigation: true,
  },
  {
    path: identityPaths.workloadIdentityPattern,
    component: WorkloadIdentityDetailsPage,
    pageTitle: identityName,
    breadcrumbs: (params) => [
      OUTBOUND_AUTH_CRUMB,
      { text: identityName(params), href: identityPaths.workloadIdentity(identityName(params)) },
    ],
  },
];
