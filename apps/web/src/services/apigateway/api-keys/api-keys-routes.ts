import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';

const ApiKeysPage = lazy(async () => ({
  default: (await import('./ApiKeysPage')).ApiKeysPage,
}));
const CreateApiKeyPage = lazy(async () => ({
  default: (await import('./CreateApiKeyPage')).CreateApiKeyPage,
}));
const ImportApiKeysPage = lazy(async () => ({
  default: (await import('./ImportApiKeysPage')).ImportApiKeysPage,
}));
const ApiKeyDetailPage = lazy(async () => ({
  default: (await import('./ApiKeyDetailPage')).ApiKeyDetailPage,
}));

export const API_KEYS_TITLE = 'API keys';
const API_KEYS_BREADCRUMB: Breadcrumb = { text: API_KEYS_TITLE, href: apigatewayPaths.apiKeys };

export const API_KEY_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.apiKeys,
    component: ApiKeysPage,
    pageTitle: () => API_KEYS_TITLE,
    breadcrumbs: () => [API_KEYS_BREADCRUMB],
  },
  {
    path: apigatewayPaths.createApiKey,
    component: CreateApiKeyPage,
    pageTitle: () => `Create API key | ${API_KEYS_TITLE}`,
    breadcrumbs: () => [
      API_KEYS_BREADCRUMB,
      { text: 'Create API key', href: apigatewayPaths.createApiKey },
    ],
    closesNavigation: true,
  },
  {
    path: apigatewayPaths.importApiKeys,
    component: ImportApiKeysPage,
    pageTitle: () => `Import API keys | ${API_KEYS_TITLE}`,
    breadcrumbs: () => [
      API_KEYS_BREADCRUMB,
      { text: 'Import API keys', href: apigatewayPaths.importApiKeys },
    ],
    closesNavigation: true,
  },
  {
    path: apigatewayPaths.apiKeyPattern,
    component: ApiKeyDetailPage,
    pageTitle: (params) => `${params.keyId ?? ''} | ${API_KEYS_TITLE}`,
    breadcrumbs: (params) => [
      API_KEYS_BREADCRUMB,
      { text: params.keyId ?? '', href: apigatewayPaths.apiKey(params.keyId ?? '') },
    ],
  },
];
