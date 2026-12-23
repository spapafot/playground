import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { peeringConnectionPaths } from '../vpc-paths';
import { EDIT_DNS_SEGMENT, EDIT_DNS_TITLE } from './peering-connection-pages';

const PeeringConnectionListPage = lazy(async () => ({
  default: (await import('./PeeringConnectionListPage')).PeeringConnectionListPage,
}));
const PeeringConnectionDetailPage = lazy(async () => ({
  default: (await import('./PeeringConnectionDetailPage')).PeeringConnectionDetailPage,
}));
const CreatePeeringConnectionPage = lazy(async () => ({
  default: (await import('./CreatePeeringConnectionPage')).CreatePeeringConnectionPage,
}));
const EditPeeringDnsPage = lazy(async () => ({
  default: (await import('./EditPeeringDnsPage')).EditPeeringDnsPage,
}));

export const peeringConnectionsRoutes = resourceRoutes({
  paths: peeringConnectionPaths,
  listTitle: 'Peering connections',
  resourceType: 'peering connection',
  list: PeeringConnectionListPage,
  details: PeeringConnectionDetailPage,
  create: CreatePeeringConnectionPage,
  subpages: [{ segment: EDIT_DNS_SEGMENT, title: EDIT_DNS_TITLE, component: EditPeeringDnsPage }],
});
