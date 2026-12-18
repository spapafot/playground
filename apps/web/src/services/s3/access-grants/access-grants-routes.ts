import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { accessGrantsPaths } from './access-grants-paths';

const AccessGrantsPage = lazy(async () => ({
  default: (await import('./AccessGrantsPage')).AccessGrantsPage,
}));
const RegisterLocationPage = lazy(async () => ({
  default: (await import('./RegisterLocationPage')).RegisterLocationPage,
}));
const CreateGrantPage = lazy(async () => ({
  default: (await import('./CreateGrantPage')).CreateGrantPage,
}));
const EditAccessGrantsPolicyPage = lazy(async () => ({
  default: (await import('./EditAccessGrantsPolicyPage')).EditAccessGrantsPolicyPage,
}));

const OVERVIEW_BREADCRUMB: Breadcrumb = {
  text: 'Access Grants',
  href: accessGrantsPaths.overview,
};

export const accessGrantsRoutes: ServiceRoute[] = [
  {
    path: accessGrantsPaths.overview,
    component: AccessGrantsPage,
    pageTitle: () => 'S3 Access Grants',
    breadcrumbs: () => [OVERVIEW_BREADCRUMB],
  },
  {
    path: accessGrantsPaths.registerLocation,
    component: RegisterLocationPage,
    pageTitle: () => 'Register location',
    breadcrumbs: () => [
      OVERVIEW_BREADCRUMB,
      { text: 'Register location', href: accessGrantsPaths.registerLocation },
    ],
    closesNavigation: true,
  },
  {
    path: accessGrantsPaths.createGrant,
    component: CreateGrantPage,
    pageTitle: () => 'Create grant',
    breadcrumbs: () => [
      OVERVIEW_BREADCRUMB,
      { text: 'Create grant', href: accessGrantsPaths.createGrant },
    ],
    closesNavigation: true,
  },
  {
    path: accessGrantsPaths.editPolicy,
    component: EditAccessGrantsPolicyPage,
    pageTitle: () => 'Edit resource policy',
    breadcrumbs: () => [
      OVERVIEW_BREADCRUMB,
      { text: 'Edit resource policy', href: accessGrantsPaths.editPolicy },
    ],
    closesNavigation: true,
  },
];
