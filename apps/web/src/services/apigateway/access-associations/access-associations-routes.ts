import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';

const AccessAssociationsPage = lazy(async () => ({
  default: (await import('./AccessAssociationsPage')).AccessAssociationsPage,
}));

export const ACCESS_ASSOCIATIONS_TITLE = 'Domain name access associations';

export const ACCESS_ASSOCIATION_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.accessAssociations,
    component: AccessAssociationsPage,
    pageTitle: () => ACCESS_ASSOCIATIONS_TITLE,
    breadcrumbs: () => [
      { text: ACCESS_ASSOCIATIONS_TITLE, href: apigatewayPaths.accessAssociations },
    ],
  },
];
