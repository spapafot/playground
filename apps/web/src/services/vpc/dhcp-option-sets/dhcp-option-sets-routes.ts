import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { dhcpOptionSetPaths } from '../vpc-paths';

const DhcpOptionSetListPage = lazy(async () => ({
  default: (await import('./DhcpOptionSetListPage')).DhcpOptionSetListPage,
}));
const DhcpOptionSetDetailPage = lazy(async () => ({
  default: (await import('./DhcpOptionSetDetailPage')).DhcpOptionSetDetailPage,
}));
const CreateDhcpOptionSetPage = lazy(async () => ({
  default: (await import('./CreateDhcpOptionSetPage')).CreateDhcpOptionSetPage,
}));

export const dhcpOptionSetsRoutes = resourceRoutes({
  paths: dhcpOptionSetPaths,
  listTitle: 'DHCP option sets',
  resourceType: 'DHCP option set',
  list: DhcpOptionSetListPage,
  details: DhcpOptionSetDetailPage,
  create: CreateDhcpOptionSetPage,
});
