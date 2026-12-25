import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { agentCorePageRoute } from '../agentcore-route-helpers';
import { capacityPaths } from './capacity-paths';
import { CapacityProviderBreadcrumbs } from './CapacityProviderBreadcrumbs';

const CapacityProvidersPage = lazy(async () => ({
  default: (await import('./CapacityProvidersPage')).CapacityProvidersPage,
}));
const CreateCapacityProviderPage = lazy(async () => ({
  default: (await import('./CreateCapacityProviderPage')).CreateCapacityProviderPage,
}));
const CapacityProviderDetailsPage = lazy(async () => ({
  default: (await import('./CapacityProviderDetailsPage')).CapacityProviderDetailsPage,
}));

const LIST_TITLE = 'Capacity providers';
const CREATE_TITLE = 'Create capacity provider';
const LIST_CRUMB: Breadcrumb = { text: LIST_TITLE, href: capacityPaths.list };

const providerIdOf = (params: RouteParams) => params.capacityProviderId ?? '';

/** Static segments ("create") come before the parameter routes. */
export const capacityProviderRoutes: ServiceRoute[] = [
  agentCorePageRoute({
    path: capacityPaths.list,
    component: CapacityProvidersPage,
    title: LIST_TITLE,
  }),
  {
    path: capacityPaths.create,
    component: CreateCapacityProviderPage,
    pageTitle: () => CREATE_TITLE,
    breadcrumbs: () => [LIST_CRUMB, { text: CREATE_TITLE, href: capacityPaths.create }],
    closesNavigation: true,
  },
  {
    path: capacityPaths.providerPattern,
    component: CapacityProviderDetailsPage,
    pageTitle: providerIdOf,
    breadcrumbs: (params) => {
      const id = providerIdOf(params);
      return [LIST_CRUMB, { text: id, href: capacityPaths.provider(id) }];
    },
    breadcrumbGroup: CapacityProviderBreadcrumbs,
  },
];
