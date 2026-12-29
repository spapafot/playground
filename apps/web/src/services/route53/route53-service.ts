import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { ROUTE53_BASE_PATH, route53Paths } from './route53-paths';

const HostedZonesPage = lazy(async () => ({
  default: (await import('./list/HostedZonesPage')).HostedZonesPage,
}));

const LIST_TITLE = 'Hosted zones';

export const route53Service: ServiceDefinition = {
  id: 'route53',
  name: 'Route 53',
  fullName: 'Route 53',
  documentTitleName: 'Route 53',
  description: 'Host DNS zones, route traffic with records and check the health of endpoints',
  category: 'Networking & Content Delivery',
  icon: SERVICE_ICONS.route53,
  basePath: ROUTE53_BASE_PATH,
  homePath: route53Paths.hostedZones,
  navItems: [{ type: 'link', text: LIST_TITLE, href: route53Paths.hostedZones }],
  routes: [
    {
      path: route53Paths.hostedZones,
      component: HostedZonesPage,
      pageTitle: () => LIST_TITLE,
      breadcrumbs: () => [{ text: LIST_TITLE, href: route53Paths.hostedZones }],
    },
  ],
};
