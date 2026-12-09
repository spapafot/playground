import { lazy } from 'react';

import type { RouteParams, ServiceRoute } from '../../types';
import { amplifyPaths } from '../amplify-paths';

const GeneralSettingsPage = lazy(async () => ({
  default: (await import('./GeneralSettingsPage')).GeneralSettingsPage,
}));
const EditGeneralSettingsPage = lazy(async () => ({
  default: (await import('./EditGeneralSettingsPage')).EditGeneralSettingsPage,
}));
const ServiceRolePage = lazy(async () => ({
  default: (await import('./ServiceRolePage')).ServiceRolePage,
}));
const RepositorySettingsPage = lazy(async () => ({
  default: (await import('./RepositorySettingsPage')).RepositorySettingsPage,
}));
const BranchSettingsPage = lazy(async () => ({
  default: (await import('./BranchSettingsPage')).BranchSettingsPage,
}));

function appId(params: RouteParams): string {
  return params.appId ?? '';
}

/** Amplify draws its own header and crumbs; these feed the document title and search. */
export const settingsRoutes: ServiceRoute[] = [
  {
    path: '/amplify/apps/:appId/general',
    component: GeneralSettingsPage,
    pageTitle: () => 'General Settings',
    breadcrumbs: (params) => [
      { text: 'App settings: General settings', href: amplifyPaths.generalSettings(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/general/edit',
    component: EditGeneralSettingsPage,
    pageTitle: () => 'Edit General Settings',
    breadcrumbs: (params) => [
      { text: 'Edit', href: amplifyPaths.editGeneralSettings(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/general/service-role',
    component: ServiceRolePage,
    pageTitle: () => 'Edit Service Role',
    breadcrumbs: (params) => [
      { text: 'Edit service role', href: amplifyPaths.serviceRole(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/general/repository',
    component: RepositorySettingsPage,
    pageTitle: () => 'Repository Settings',
    breadcrumbs: (params) => [
      { text: 'Repository settings', href: amplifyPaths.repositorySettings(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/repository',
    component: BranchSettingsPage,
    pageTitle: () => 'Branch Settings',
    breadcrumbs: (params) => [
      { text: 'App settings: Branch settings', href: amplifyPaths.branchSettings(appId(params)) },
    ],
  },
];
