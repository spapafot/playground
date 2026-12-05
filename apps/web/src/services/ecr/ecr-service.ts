import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { buildEcrNavItems, RepositoryNavigation, REPOSITORIES_TITLE } from './EcrNavigation';
import { shortDigest } from './ecr-format';
import { ECR_BASE_PATH, ecrPaths } from './ecr-paths';

const RepositoryListPage = lazy(async () => ({
  default: (await import('./repositories/RepositoryListPage')).RepositoryListPage,
}));
const CreateRepositoryPage = lazy(async () => ({
  default: (await import('./repositories/CreateRepositoryPage')).CreateRepositoryPage,
}));
const RepositoryPage = lazy(async () => ({
  default: (await import('./repository/RepositoryPage')).RepositoryPage,
}));
const EditRepositoryPage = lazy(async () => ({
  default: (await import('./repositories/EditRepositoryPage')).EditRepositoryPage,
}));
const ImageDetailPage = lazy(async () => ({
  default: (await import('./images/ImageDetailPage')).ImageDetailPage,
}));

const CREATE_TITLE = 'Create private repository';
// The console links "Private registry" to its Features & Settings page, which Playground has not
const PRIVATE_REGISTRY_BREADCRUMB: Breadcrumb = {
  text: 'Private registry',
  href: ecrPaths.repositories,
};
const REPOSITORIES_BREADCRUMB: Breadcrumb = {
  text: REPOSITORIES_TITLE,
  href: ecrPaths.repositories,
};

function repositoryName(params: RouteParams): string {
  return params.name ?? '';
}

function repositoryBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = repositoryName(params);
  return [
    PRIVATE_REGISTRY_BREADCRUMB,
    REPOSITORIES_BREADCRUMB,
    { text: name, href: ecrPaths.repository(name) },
  ];
}

export const ecrService: ServiceDefinition = {
  id: 'ecr',
  name: 'ECR',
  fullName: 'Amazon ECR',
  navigationTitle: 'Amazon Elastic Container Registry',
  documentTitleName: 'Elastic Container Registry',
  description: 'Store, share and deploy container images',
  category: 'Containers',
  icon: SERVICE_ICONS.ecr,
  basePath: ECR_BASE_PATH,
  homePath: ecrPaths.repositories,
  navItems: buildEcrNavItems(),
  routes: [
    {
      path: ecrPaths.repositories,
      component: RepositoryListPage,
      pageTitle: () => 'Private repositories',
      breadcrumbs: () => [PRIVATE_REGISTRY_BREADCRUMB, REPOSITORIES_BREADCRUMB],
    },
    {
      path: ecrPaths.createRepository,
      component: CreateRepositoryPage,
      pageTitle: () => CREATE_TITLE,
      breadcrumbs: () => [
        PRIVATE_REGISTRY_BREADCRUMB,
        REPOSITORIES_BREADCRUMB,
        { text: CREATE_TITLE, href: ecrPaths.createRepository },
      ],
      closesNavigation: true,
    },
    {
      path: ecrPaths.repositoryPattern,
      component: RepositoryPage,
      pageTitle: (params) => `${repositoryName(params)} | Private repository`,
      breadcrumbs: repositoryBreadcrumbs,
      sideNavigation: RepositoryNavigation,
    },
    {
      path: ecrPaths.editRepositoryPattern,
      component: EditRepositoryPage,
      pageTitle: (params) => `Edit | ${repositoryName(params)} | Private repository`,
      breadcrumbs: (params) => [
        ...repositoryBreadcrumbs(params),
        { text: 'Edit', href: ecrPaths.editRepository(repositoryName(params)) },
      ],
      closesNavigation: true,
    },
    {
      path: ecrPaths.imagePattern,
      component: ImageDetailPage,
      pageTitle: (params) => `${shortDigest(params.digest ?? '')} | ${repositoryName(params)}`,
      breadcrumbs: (params) => [
        ...repositoryBreadcrumbs(params),
        {
          text: shortDigest(params.digest ?? ''),
          href: ecrPaths.image(repositoryName(params), params.digest ?? ''),
        },
      ],
      sideNavigation: RepositoryNavigation,
    },
  ],
};
