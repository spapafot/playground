import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import type { ServiceRoute } from '../types';
import { accessPointPaths } from './access-points/access-points-paths';
import { accessPointRoutes } from './access-points/access-points-routes';
import { accountSettingsPaths } from './account-settings/account-settings-paths';
import { accountSettingsRoutes } from './account-settings/account-settings-routes';
import { batchJobPaths } from './batch-operations/batch-jobs-paths';
import { batchJobRoutes } from './batch-operations/batch-jobs-routes';

/** The side navigation after "General purpose buckets", in the console's order. */
export const s3AreaNavItems: SideNavigationProps.Item[] = [
  {
    type: 'section',
    text: 'Access management and security',
    items: [{ type: 'link', text: 'Access Points', href: accessPointPaths.list }],
  },
  {
    type: 'section',
    text: 'Storage management and insights',
    items: [{ type: 'link', text: 'Batch Operations', href: batchJobPaths.list }],
  },
  { type: 'divider' },
  {
    type: 'link',
    text: 'Account and organization settings',
    href: accountSettingsPaths.overview,
  },
];

export const s3AreaRoutes: ServiceRoute[] = [
  ...accessPointRoutes,
  ...batchJobRoutes,
  ...accountSettingsRoutes,
];
