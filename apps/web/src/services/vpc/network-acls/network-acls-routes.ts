import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { networkAclPaths } from '../vpc-paths';
import { EDIT_RULES_PAGES, EDIT_SUBNETS_PAGE } from './network-acl-pages';

const NetworkAclListPage = lazy(async () => ({
  default: (await import('./NetworkAclListPage')).NetworkAclListPage,
}));
const NetworkAclDetailPage = lazy(async () => ({
  default: (await import('./NetworkAclDetailPage')).NetworkAclDetailPage,
}));
const CreateNetworkAclPage = lazy(async () => ({
  default: (await import('./CreateNetworkAclPage')).CreateNetworkAclPage,
}));
const EditInboundRulesPage = lazy(async () => ({
  default: (await import('./EditNetworkAclRulesPage')).EditInboundRulesPage,
}));
const EditOutboundRulesPage = lazy(async () => ({
  default: (await import('./EditNetworkAclRulesPage')).EditOutboundRulesPage,
}));
const EditNetworkAclSubnetsPage = lazy(async () => ({
  default: (await import('./EditNetworkAclSubnetsPage')).EditNetworkAclSubnetsPage,
}));

export const networkAclsRoutes = resourceRoutes({
  paths: networkAclPaths,
  listTitle: 'Network ACLs',
  resourceType: 'network ACL',
  list: NetworkAclListPage,
  details: NetworkAclDetailPage,
  create: CreateNetworkAclPage,
  subpages: [
    { ...EDIT_RULES_PAGES.inbound, component: EditInboundRulesPage },
    { ...EDIT_RULES_PAGES.outbound, component: EditOutboundRulesPage },
    { ...EDIT_SUBNETS_PAGE, component: EditNetworkAclSubnetsPage },
  ],
});
