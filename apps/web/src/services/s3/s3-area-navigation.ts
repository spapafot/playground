import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import type { ServiceRoute } from '../types';
import { accessPointPaths } from './access-points/access-points-paths';
import { accessPointRoutes } from './access-points/access-points-routes';

/** The side navigation after "General purpose buckets", in the console's order. */
export const s3AreaNavItems: SideNavigationProps.Item[] = [
  {
    type: 'section',
    text: 'Access management and security',
    items: [{ type: 'link', text: 'Access Points', href: accessPointPaths.list }],
  },
];

export const s3AreaRoutes: ServiceRoute[] = [...accessPointRoutes];
