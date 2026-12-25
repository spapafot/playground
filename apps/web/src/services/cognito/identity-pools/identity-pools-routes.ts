import { type ComponentType, lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { cognitoPaths } from '../cognito-paths';
import { IDENTITY_POOL_TABS, identityPoolsPaths } from './identity-pools-paths';
import { IdentityPoolBreadcrumbs } from './IdentityPoolBreadcrumbs';

const IdentityPoolListPage = lazy(async () => ({
  default: (await import('./IdentityPoolListPage')).IdentityPoolListPage,
}));
const CreateIdentityPoolPage = lazy(async () => ({
  default: (await import('./create/CreateIdentityPoolPage')).CreateIdentityPoolPage,
}));
const IdentityPoolPage = lazy(async () => ({
  default: (await import('./pool/IdentityPoolPage')).IdentityPoolPage,
}));
const EditAuthenticatedAccessPage = lazy(async () => ({
  default: (await import('./pool/EditAccessPages')).EditAuthenticatedAccessPage,
}));
const EditGuestAccessPage = lazy(async () => ({
  default: (await import('./pool/EditAccessPages')).EditGuestAccessPage,
}));
const IdentityPage = lazy(async () => ({
  default: (await import('./pool/IdentityPage')).IdentityPage,
}));
const AddProviderPage = lazy(async () => ({
  default: (await import('./providers/AddProviderPage')).AddProviderPage,
}));
const ProviderPage = lazy(async () => ({
  default: (await import('./providers/ProviderPage')).ProviderPage,
}));
const EditRoleSettingsPage = lazy(async () => ({
  default: (await import('./providers/EditMappingPages')).EditRoleSettingsPage,
}));
const EditAttributesPage = lazy(async () => ({
  default: (await import('./providers/EditMappingPages')).EditAttributesPage,
}));

const IDENTITY_POOLS_BREADCRUMB: Breadcrumb = {
  text: 'Identity pools',
  href: cognitoPaths.identityPools,
};

const poolId = (params: RouteParams) => params.identityPoolId ?? '';
const providerKey = (params: RouteParams) => params.providerKey ?? '';

/** A page of one pool. Its crumbs follow the pool's, whose name IdentityPoolBreadcrumbs loads. */
function poolRoute(options: {
  path: string;
  title: string;
  component: ComponentType;
  crumbs?: (params: RouteParams) => Breadcrumb[];
  closesNavigation?: boolean;
}): ServiceRoute {
  return {
    path: options.path,
    component: options.component,
    pageTitle: (params) => `${options.title} | ${poolId(params)}`,
    breadcrumbs: (params) => [
      IDENTITY_POOLS_BREADCRUMB,
      { text: poolId(params), href: identityPoolsPaths.pool(poolId(params)) },
      ...(options.crumbs?.(params) ?? []),
    ],
    breadcrumbGroup: IdentityPoolBreadcrumbs,
    ...(options.closesNavigation ? { closesNavigation: true } : {}),
  };
}

function providerCrumb(params: RouteParams): Breadcrumb {
  return {
    text: 'Identity provider',
    href: identityPoolsPaths.provider(poolId(params), providerKey(params)),
  };
}

export const identityPoolsRoutes: ServiceRoute[] = [
  {
    path: cognitoPaths.identityPools,
    component: IdentityPoolListPage,
    pageTitle: () => 'Identity pools',
    breadcrumbs: () => [IDENTITY_POOLS_BREADCRUMB],
  },
  {
    path: identityPoolsPaths.create,
    component: CreateIdentityPoolPage,
    pageTitle: () => 'Create identity pool',
    breadcrumbs: () => [
      IDENTITY_POOLS_BREADCRUMB,
      { text: 'Create identity pool', href: identityPoolsPaths.create },
    ],
    closesNavigation: true,
  },
  poolRoute({
    path: identityPoolsPaths.poolPattern,
    title: 'Identity pool',
    component: IdentityPoolPage,
  }),
  poolRoute({
    path: identityPoolsPaths.editAuthenticatedAccessPattern,
    title: 'Edit authenticated access',
    component: EditAuthenticatedAccessPage,
    crumbs: (params) => [
      {
        text: 'Edit authenticated access',
        href: identityPoolsPaths.editAuthenticatedAccess(poolId(params)),
      },
    ],
    closesNavigation: true,
  }),
  poolRoute({
    path: identityPoolsPaths.editGuestAccessPattern,
    title: 'Edit guest access',
    component: EditGuestAccessPage,
    crumbs: (params) => [
      { text: 'Edit guest access', href: identityPoolsPaths.editGuestAccess(poolId(params)) },
    ],
    closesNavigation: true,
  }),
  poolRoute({
    path: identityPoolsPaths.addProviderPattern,
    title: 'Add identity provider',
    component: AddProviderPage,
    crumbs: (params) => [
      { text: 'Add identity provider', href: identityPoolsPaths.addProvider(poolId(params)) },
    ],
    closesNavigation: true,
  }),
  poolRoute({
    path: identityPoolsPaths.providerPattern,
    title: 'Identity provider',
    component: ProviderPage,
    crumbs: (params) => [providerCrumb(params)],
  }),
  poolRoute({
    path: identityPoolsPaths.editRoleSettingsPattern,
    title: 'Edit role settings',
    component: EditRoleSettingsPage,
    crumbs: (params) => [
      providerCrumb(params),
      {
        text: 'Edit role settings',
        href: identityPoolsPaths.editRoleSettings(poolId(params), providerKey(params)),
      },
    ],
    closesNavigation: true,
  }),
  poolRoute({
    path: identityPoolsPaths.editAttributesPattern,
    title: 'Edit attributes for access control',
    component: EditAttributesPage,
    crumbs: (params) => [
      providerCrumb(params),
      {
        text: 'Edit attributes for access control',
        href: identityPoolsPaths.editAttributes(poolId(params), providerKey(params)),
      },
    ],
    closesNavigation: true,
  }),
  poolRoute({
    path: identityPoolsPaths.identityPattern,
    title: 'Identity',
    component: IdentityPage,
    crumbs: (params) => [
      {
        text: 'Identity browser',
        href: identityPoolsPaths.pool(poolId(params), IDENTITY_POOL_TABS.identityBrowser),
      },
      {
        text: params.identityId ?? '',
        href: identityPoolsPaths.identity(poolId(params), params.identityId ?? ''),
      },
    ],
  }),
];
