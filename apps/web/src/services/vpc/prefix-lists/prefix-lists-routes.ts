import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { prefixListPaths } from '../vpc-paths';
import { MODIFY_SEGMENT, MODIFY_TITLE, RESTORE_SEGMENT, RESTORE_TITLE } from './prefix-list-pages';

const PrefixListListPage = lazy(async () => ({
  default: (await import('./PrefixListListPage')).PrefixListListPage,
}));
const PrefixListDetailPage = lazy(async () => ({
  default: (await import('./PrefixListDetailPage')).PrefixListDetailPage,
}));
const CreatePrefixListPage = lazy(async () => ({
  default: (await import('./CreatePrefixListPage')).CreatePrefixListPage,
}));
const ModifyPrefixListPage = lazy(async () => ({
  default: (await import('./ModifyPrefixListPage')).ModifyPrefixListPage,
}));
const RestorePrefixListPage = lazy(async () => ({
  default: (await import('./RestorePrefixListPage')).RestorePrefixListPage,
}));

export const prefixListsRoutes = resourceRoutes({
  paths: prefixListPaths,
  listTitle: 'Managed prefix lists',
  resourceType: 'prefix list',
  list: PrefixListListPage,
  details: PrefixListDetailPage,
  create: CreatePrefixListPage,
  subpages: [
    { segment: MODIFY_SEGMENT, title: MODIFY_TITLE, component: ModifyPrefixListPage },
    { segment: RESTORE_SEGMENT, title: RESTORE_TITLE, component: RestorePrefixListPage },
  ],
});
