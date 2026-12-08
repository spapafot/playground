import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const AmiListPage = lazy(async () => ({
  default: (await import('./AmiListPage')).AmiListPage,
}));
const AmiCatalogPage = lazy(async () => ({
  default: (await import('./AmiCatalogPage')).AmiCatalogPage,
}));
const AmiDetailPage = lazy(async () => ({
  default: (await import('./AmiDetailPage')).AmiDetailPage,
}));
const CopyAmiPage = lazy(async () => ({
  default: (await import('./CopyAmiPage')).CopyAmiPage,
}));
const EditAmiPermissionsPage = lazy(async () => ({
  default: (await import('./EditAmiPermissionsPage')).EditAmiPermissionsPage,
}));

const AMIS_BREADCRUMB: Breadcrumb = { text: 'AMIs', href: ec2Paths.amis };

function imageIdOf(params: RouteParams): string {
  return params.imageId ?? '';
}

function amiBreadcrumb(params: RouteParams): Breadcrumb {
  return { text: imageIdOf(params), href: ec2Paths.ami(imageIdOf(params)) };
}

// Static segments such as "create" come before the routes with a parameter.
export const imagesRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.amis,
    component: AmiListPage,
    pageTitle: () => 'AMIs',
    breadcrumbs: () => [AMIS_BREADCRUMB],
  },
  {
    path: ec2Paths.amiCatalog,
    component: AmiCatalogPage,
    pageTitle: () => 'AMI Catalog',
    breadcrumbs: () => [{ text: 'AMI Catalog', href: ec2Paths.amiCatalog }],
  },
  {
    path: ec2Paths.amiPattern,
    component: AmiDetailPage,
    pageTitle: imageIdOf,
    breadcrumbs: (params) => [AMIS_BREADCRUMB, amiBreadcrumb(params)],
  },
  {
    path: ec2Paths.copyAmiPattern,
    component: CopyAmiPage,
    pageTitle: () => 'Copy AMI',
    breadcrumbs: (params) => [
      AMIS_BREADCRUMB,
      amiBreadcrumb(params),
      { text: 'Copy AMI', href: ec2Paths.copyAmi(imageIdOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: ec2Paths.amiPermissionsPattern,
    component: EditAmiPermissionsPage,
    pageTitle: () => 'Edit AMI permissions',
    breadcrumbs: (params) => [
      AMIS_BREADCRUMB,
      amiBreadcrumb(params),
      { text: 'Edit AMI permissions', href: ec2Paths.amiPermissions(imageIdOf(params)) },
    ],
    closesNavigation: true,
  },
];
