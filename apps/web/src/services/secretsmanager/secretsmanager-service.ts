import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { SECRETS_MANAGER_BASE_PATH, secretsManagerPaths } from './secretsmanager-paths';

const SecretsListPage = lazy(async () => ({
  default: (await import('./list/SecretsListPage')).SecretsListPage,
}));
const StoreSecretPage = lazy(async () => ({
  default: (await import('./store/StoreSecretPage')).StoreSecretPage,
}));
const SecretPage = lazy(async () => ({
  default: (await import('./secret/SecretPage')).SecretPage,
}));

const SECRETS_TITLE = 'Secrets';
const STORE_TITLE = 'Store a new secret';
const SECRETS_BREADCRUMB: Breadcrumb = { text: SECRETS_TITLE, href: secretsManagerPaths.secrets };

function secretName(params: RouteParams): string {
  return params.name ?? '';
}

export const secretsManagerService: ServiceDefinition = {
  id: 'secretsmanager',
  name: 'Secrets Manager',
  // The captures' side nav title and first breadcrumb
  fullName: 'AWS Secrets Manager',
  documentTitleName: 'Secrets Manager',
  description: 'Store, retrieve and rotate secrets such as database credentials and API keys',
  category: 'Security, Identity, & Compliance',
  icon: SERVICE_ICONS.secretsmanager,
  basePath: SECRETS_MANAGER_BASE_PATH,
  homePath: secretsManagerPaths.secrets,
  navItems: [{ type: 'link', text: SECRETS_TITLE, href: secretsManagerPaths.secrets }],
  routes: [
    {
      path: secretsManagerPaths.secrets,
      component: SecretsListPage,
      pageTitle: () => SECRETS_TITLE,
      breadcrumbs: () => [SECRETS_BREADCRUMB],
    },
    {
      path: secretsManagerPaths.storeSecret,
      component: StoreSecretPage,
      pageTitle: () => STORE_TITLE,
      breadcrumbs: () => [
        SECRETS_BREADCRUMB,
        { text: STORE_TITLE, href: secretsManagerPaths.storeSecret },
      ],
      closesNavigation: true,
    },
    {
      path: secretsManagerPaths.secretPattern,
      component: SecretPage,
      pageTitle: secretName,
      breadcrumbs: (params) => [
        SECRETS_BREADCRUMB,
        { text: secretName(params), href: secretsManagerPaths.secret(secretName(params)) },
      ],
    },
  ],
};
