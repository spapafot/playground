import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import {
  buildEcrNavItems,
  FEATURES_SETTINGS_TITLE,
  RepositoryNavigation,
  REPOSITORIES_TITLE,
} from './EcrNavigation';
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

const FeaturesSettingsPage = lazy(async () => ({
  default: (await import('./registry/FeaturesSettingsPage')).FeaturesSettingsPage,
}));
const RegistryPermissionsPage = lazy(async () => ({
  default: (await import('./registry/RegistryPermissionsPage')).RegistryPermissionsPage,
}));
const ReplicationPage = lazy(async () => ({
  default: (await import('./registry/ReplicationPage')).ReplicationPage,
}));
const CacheRulesPage = lazy(async () => ({
  default: (await import('./pull-through-cache/CacheRulesPage')).CacheRulesPage,
}));
const CreateCacheRulePage = lazy(async () => ({
  default: (await import('./pull-through-cache/CreateCacheRulePage')).CreateCacheRulePage,
}));
const CreationTemplatesPage = lazy(async () => ({
  default: (await import('./creation-templates/CreationTemplatesPage')).CreationTemplatesPage,
}));
const CreateCreationTemplatePage = lazy(async () => ({
  default: (await import('./creation-templates/CreateCreationTemplatePage'))
    .CreateCreationTemplatePage,
}));
const EditCreationTemplatePage = lazy(async () => ({
  default: (await import('./creation-templates/EditCreationTemplatePage')).EditCreationTemplatePage,
}));
const EditScanningPage = lazy(async () => ({
  default: (await import('./registry/EditScanningPage')).EditScanningPage,
}));

const CREATE_TITLE = 'Create private repository';
const PRIVATE_REGISTRY_BREADCRUMB: Breadcrumb = {
  text: 'Private registry',
  href: ecrPaths.featuresSettings,
};
const FEATURES_SETTINGS_BREADCRUMB: Breadcrumb = {
  text: FEATURES_SETTINGS_TITLE,
  href: ecrPaths.featuresSettings,
};
const CACHE_RULES_BREADCRUMB: Breadcrumb = {
  text: 'Pull through cache',
  href: ecrPaths.cacheRules,
};
const TEMPLATES_BREADCRUMB: Breadcrumb = {
  text: 'Repository creation templates',
  href: ecrPaths.creationTemplates,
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

function featureBreadcrumbs(...crumbs: Breadcrumb[]): Breadcrumb[] {
  return [PRIVATE_REGISTRY_BREADCRUMB, FEATURES_SETTINGS_BREADCRUMB, ...crumbs];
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
    {
      path: ecrPaths.featuresSettings,
      component: FeaturesSettingsPage,
      pageTitle: () => FEATURES_SETTINGS_TITLE,
      breadcrumbs: () => featureBreadcrumbs(),
    },
    {
      path: ecrPaths.registryPermissions,
      component: RegistryPermissionsPage,
      pageTitle: () => 'Registry permissions',
      breadcrumbs: () =>
        featureBreadcrumbs({ text: 'Permissions', href: ecrPaths.registryPermissions }),
    },
    {
      path: ecrPaths.replication,
      component: ReplicationPage,
      pageTitle: () => 'Replication',
      breadcrumbs: () => featureBreadcrumbs({ text: 'Replication', href: ecrPaths.replication }),
    },
    {
      path: ecrPaths.cacheRules,
      component: CacheRulesPage,
      pageTitle: () => 'Pull through cache',
      breadcrumbs: () => featureBreadcrumbs(CACHE_RULES_BREADCRUMB),
    },
    {
      path: ecrPaths.createCacheRule,
      component: CreateCacheRulePage,
      pageTitle: () => 'Add pull through cache rule',
      breadcrumbs: () =>
        featureBreadcrumbs(CACHE_RULES_BREADCRUMB, {
          text: 'Add rule',
          href: ecrPaths.createCacheRule,
        }),
      closesNavigation: true,
    },
    {
      path: ecrPaths.creationTemplates,
      component: CreationTemplatesPage,
      pageTitle: () => 'Repository creation templates',
      breadcrumbs: () => featureBreadcrumbs(TEMPLATES_BREADCRUMB),
    },
    {
      path: ecrPaths.createCreationTemplate,
      component: CreateCreationTemplatePage,
      pageTitle: () => 'Create repository creation template',
      breadcrumbs: () =>
        featureBreadcrumbs(TEMPLATES_BREADCRUMB, {
          text: 'Create template',
          href: ecrPaths.createCreationTemplate,
        }),
      closesNavigation: true,
    },
    {
      path: ecrPaths.editCreationTemplatePattern,
      component: EditCreationTemplatePage,
      pageTitle: ({ prefix = '' }) => `Edit | ${prefix} | Repository creation template`,
      breadcrumbs: ({ prefix = '' }) =>
        featureBreadcrumbs(TEMPLATES_BREADCRUMB, {
          text: `Edit ${prefix}`,
          href: ecrPaths.editCreationTemplate(prefix),
        }),
      closesNavigation: true,
    },
    {
      path: ecrPaths.editScanning,
      component: EditScanningPage,
      pageTitle: () => 'Edit scanning configuration',
      breadcrumbs: () =>
        featureBreadcrumbs({ text: 'Edit scanning configuration', href: ecrPaths.editScanning }),
      closesNavigation: true,
    },
  ],
};
