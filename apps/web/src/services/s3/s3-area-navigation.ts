import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import type { ServiceRoute } from '../types';
import { accessAnalyzerPaths } from './access-analyzer/access-analyzer-paths';
import { accessAnalyzerRoutes } from './access-analyzer/access-analyzer-routes';
import { accessGrantsPaths } from './access-grants/access-grants-paths';
import { accessGrantsRoutes } from './access-grants/access-grants-routes';
import { accessPointPaths, directoryAccessPointPaths } from './access-points/access-points-paths';
import { accessPointRoutes } from './access-points/access-points-routes';
import { directoryAccessPointRoutes } from './access-points/directory-access-points-routes';
import { accountSettingsPaths } from './account-settings/account-settings-paths';
import { accountSettingsRoutes } from './account-settings/account-settings-routes';
import { batchJobPaths } from './batch-operations/batch-jobs-paths';
import { batchJobRoutes } from './batch-operations/batch-jobs-routes';
import { directoryBucketPaths } from './directory-buckets/directory-buckets-paths';
import { directoryBucketRoutes } from './directory-buckets/directory-buckets-routes';
import { fileSystemPaths } from './file-systems/file-systems-paths';
import { fileSystemRoutes } from './file-systems/file-systems-routes';
import { storageLensGroupPaths } from './storage-lens-groups/storage-lens-groups-paths';
import { storageLensGroupRoutes } from './storage-lens-groups/storage-lens-groups-routes';
import { storageLensPaths } from './storage-lens/storage-lens-paths';
import { storageLensRoutes } from './storage-lens/storage-lens-routes';
import { tableDashboardRoutes } from './storage-lens-tables/table-dashboards-routes';
import { tableBucketPaths } from './table-buckets/table-buckets-paths';
import { tableBucketRoutes } from './table-buckets/table-buckets-routes';
import { vectorBucketPaths } from './vector-buckets/vector-buckets-paths';
import { vectorBucketRoutes } from './vector-buckets/vector-buckets-routes';

/** The "Buckets" section after "General purpose buckets". */
export const s3BucketTypeNavItems: SideNavigationProps.Link[] = [
  { type: 'link', text: 'Directory buckets', href: directoryBucketPaths.list },
  { type: 'link', text: 'Table buckets', href: tableBucketPaths.list },
  { type: 'link', text: 'Vector buckets', href: vectorBucketPaths.list },
];

/** The side navigation after the "Buckets" section, in the console's order. */
export const s3AreaNavItems: SideNavigationProps.Item[] = [
  {
    type: 'section',
    text: 'Files',
    items: [{ type: 'link', text: 'File systems', href: fileSystemPaths.list }],
  },
  {
    type: 'section',
    text: 'Access management and security',
    items: [
      { type: 'link', text: 'Access Points', href: accessPointPaths.list },
      {
        type: 'link',
        text: 'Access points for directory buckets',
        href: directoryAccessPointPaths.list,
      },
      { type: 'link', text: 'Access Grants', href: accessGrantsPaths.overview },
      { type: 'link', text: 'IAM Access Analyzer', href: accessAnalyzerPaths.overview },
    ],
  },
  {
    type: 'section',
    text: 'Storage management and insights',
    items: [
      { type: 'link', text: 'Storage Lens', href: storageLensPaths.list },
      { type: 'link', text: 'Storage Lens groups', href: storageLensGroupPaths.list },
      { type: 'link', text: 'Batch Operations', href: batchJobPaths.list },
    ],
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
  ...directoryAccessPointRoutes,
  ...batchJobRoutes,
  ...accountSettingsRoutes,
  ...directoryBucketRoutes,
  ...tableBucketRoutes,
  ...vectorBucketRoutes,
  ...fileSystemRoutes,
  ...accessGrantsRoutes,
  ...accessAnalyzerRoutes,
  ...storageLensRoutes,
  ...tableDashboardRoutes,
  ...storageLensGroupRoutes,
];
