import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { CLOUDFRONT_BASE_PATH, cloudFrontPaths } from './cloudfront-paths';
import {
  AccessControlBreadcrumbs,
  DistributionBreadcrumbs,
} from './distribution/CloudFrontBreadcrumbs';

const DistributionsPage = lazy(async () => ({
  default: (await import('./list/DistributionsPage')).DistributionsPage,
}));
const CreateDistributionPage = lazy(async () => ({
  default: (await import('./create/CreateDistributionPage')).CreateDistributionPage,
}));
const DistributionPage = lazy(async () => ({
  default: (await import('./distribution/DistributionPage')).DistributionPage,
}));
const EditSettingsPage = lazy(async () => ({
  default: (await import('./settings/EditSettingsPage')).EditSettingsPage,
}));
const CreateOriginPage = lazy(async () => ({
  default: (await import('./origins/OriginFormPage')).CreateOriginPage,
}));
const EditOriginPage = lazy(async () => ({
  default: (await import('./origins/OriginFormPage')).EditOriginPage,
}));
const CreateOriginGroupPage = lazy(async () => ({
  default: (await import('./origins/OriginGroupFormPage')).CreateOriginGroupPage,
}));
const EditOriginGroupPage = lazy(async () => ({
  default: (await import('./origins/OriginGroupFormPage')).EditOriginGroupPage,
}));
const CreateBehaviorPage = lazy(async () => ({
  default: (await import('./behaviors/BehaviorFormPage')).CreateBehaviorPage,
}));
const EditBehaviorPage = lazy(async () => ({
  default: (await import('./behaviors/BehaviorFormPage')).EditBehaviorPage,
}));
const CreateErrorResponsePage = lazy(async () => ({
  default: (await import('./error-pages/ErrorResponseFormPage')).CreateErrorResponsePage,
}));
const EditErrorResponsePage = lazy(async () => ({
  default: (await import('./error-pages/ErrorResponseFormPage')).EditErrorResponsePage,
}));
const CreateInvalidationPage = lazy(async () => ({
  default: (await import('./invalidations/CreateInvalidationPage')).CreateInvalidationPage,
}));
const InvalidationPage = lazy(async () => ({
  default: (await import('./invalidations/InvalidationPage')).InvalidationPage,
}));
const OriginAccessPage = lazy(async () => ({
  default: (await import('./origin-access/OriginAccessPage')).OriginAccessPage,
}));
const AccessControlPage = lazy(async () => ({
  default: (await import('./origin-access/AccessControlPage')).AccessControlPage,
}));

const DISTRIBUTIONS_TITLE = 'Distributions';
const ORIGIN_ACCESS_TITLE = 'Origin access';
const CREATE_TITLE = 'Create distribution';

const DISTRIBUTIONS_BREADCRUMB: Breadcrumb = {
  text: DISTRIBUTIONS_TITLE,
  href: cloudFrontPaths.distributions,
};
const ORIGIN_ACCESS_BREADCRUMB: Breadcrumb = {
  text: ORIGIN_ACCESS_TITLE,
  href: cloudFrontPaths.originAccess,
};
const DISTRIBUTION_PATTERN = `${cloudFrontPaths.distributions}/:distributionId`;

function distributionIdOf(params: RouteParams): string {
  return params.distributionId ?? '';
}

function distributionBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const id = distributionIdOf(params);
  return [DISTRIBUTIONS_BREADCRUMB, { text: id, href: cloudFrontPaths.distribution(id) }];
}

/** A form for a distribution or for one of its parts. */
function formRoute(
  part: string,
  title: string,
  component: ServiceDefinition['routes'][number]['component'],
): ServiceDefinition['routes'][number] {
  return {
    path: `${DISTRIBUTION_PATTERN}/${part}`,
    component,
    pageTitle: () => title,
    breadcrumbs: (params) => [
      ...distributionBreadcrumbs(params),
      { text: title, href: `${cloudFrontPaths.distribution(distributionIdOf(params))}/${part}` },
    ],
    breadcrumbGroup: DistributionBreadcrumbs,
    closesNavigation: true,
  };
}

export const cloudFrontService: ServiceDefinition = {
  id: 'cloudfront',
  name: 'CloudFront',
  fullName: 'CloudFront',
  documentTitleName: 'CloudFront',
  description:
    'Deliver content from a bucket, load balancer or API through a cache with its own address',
  category: 'Networking & Content Delivery',
  icon: SERVICE_ICONS.cloudfront,
  basePath: CLOUDFRONT_BASE_PATH,
  homePath: cloudFrontPaths.distributions,
  navItems: [
    { type: 'link', text: DISTRIBUTIONS_TITLE, href: cloudFrontPaths.distributions },
    {
      type: 'section',
      text: 'Security',
      items: [{ type: 'link', text: ORIGIN_ACCESS_TITLE, href: cloudFrontPaths.originAccess }],
    },
  ],
  routes: [
    {
      path: cloudFrontPaths.distributions,
      component: DistributionsPage,
      pageTitle: () => DISTRIBUTIONS_TITLE,
      breadcrumbs: () => [DISTRIBUTIONS_BREADCRUMB],
    },
    {
      path: cloudFrontPaths.createDistribution,
      component: CreateDistributionPage,
      pageTitle: () => CREATE_TITLE,
      breadcrumbs: () => [
        DISTRIBUTIONS_BREADCRUMB,
        { text: CREATE_TITLE, href: cloudFrontPaths.createDistribution },
      ],
      closesNavigation: true,
    },
    {
      path: DISTRIBUTION_PATTERN,
      component: DistributionPage,
      pageTitle: distributionIdOf,
      breadcrumbs: distributionBreadcrumbs,
      breadcrumbGroup: DistributionBreadcrumbs,
    },
    formRoute('edit', 'Edit settings', EditSettingsPage),
    formRoute('origins/create', 'Create origin', CreateOriginPage),
    formRoute('origins/edit', 'Edit origin', EditOriginPage),
    formRoute('origin-groups/create', 'Create origin group', CreateOriginGroupPage),
    formRoute('origin-groups/edit', 'Edit origin group', EditOriginGroupPage),
    formRoute('behaviors/create', 'Create behavior', CreateBehaviorPage),
    formRoute('behaviors/edit', 'Edit behavior', EditBehaviorPage),
    formRoute('errors/create', 'Create custom error response', CreateErrorResponsePage),
    formRoute('errors/:errorCode/edit', 'Edit custom error response', EditErrorResponsePage),
    formRoute('invalidations/create', 'Create invalidation', CreateInvalidationPage),
    {
      path: `${DISTRIBUTION_PATTERN}/invalidations/:invalidationId`,
      component: InvalidationPage,
      pageTitle: (params) => params.invalidationId ?? '',
      breadcrumbs: (params) => {
        const [id, invalidationId] = [distributionIdOf(params), params.invalidationId ?? ''];
        return [
          ...distributionBreadcrumbs(params),
          { text: 'Invalidations', href: cloudFrontPaths.distribution(id, 'invalidations') },
          { text: invalidationId, href: cloudFrontPaths.invalidation(id, invalidationId) },
        ];
      },
      breadcrumbGroup: DistributionBreadcrumbs,
    },
    {
      path: cloudFrontPaths.originAccess,
      component: OriginAccessPage,
      pageTitle: () => ORIGIN_ACCESS_TITLE,
      breadcrumbs: () => [ORIGIN_ACCESS_BREADCRUMB],
    },
    {
      path: `${cloudFrontPaths.originAccess}/:accessControlId`,
      component: AccessControlPage,
      pageTitle: (params) => params.accessControlId ?? '',
      breadcrumbs: ({ accessControlId = '' }) => [
        ORIGIN_ACCESS_BREADCRUMB,
        { text: accessControlId, href: cloudFrontPaths.accessControl(accessControlId) },
      ],
      breadcrumbGroup: AccessControlBreadcrumbs,
    },
  ],
};
