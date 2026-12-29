import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { CLOUDFRONT_BASE_PATH, cloudFrontPaths } from './cloudfront-paths';

const DistributionsPage = lazy(async () => ({
  default: (await import('./list/DistributionsPage')).DistributionsPage,
}));

const LIST_TITLE = 'Distributions';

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
  navItems: [{ type: 'link', text: LIST_TITLE, href: cloudFrontPaths.distributions }],
  routes: [
    {
      path: cloudFrontPaths.distributions,
      component: DistributionsPage,
      pageTitle: () => LIST_TITLE,
      breadcrumbs: () => [{ text: LIST_TITLE, href: cloudFrontPaths.distributions }],
    },
  ],
};
