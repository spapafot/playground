import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { natGatewayPaths } from '../vpc-paths';
import { EDIT_SECONDARY_SEGMENT, EDIT_SECONDARY_TITLE } from './nat-gateway-pages';

const NatGatewayListPage = lazy(async () => ({
  default: (await import('./NatGatewayListPage')).NatGatewayListPage,
}));
const NatGatewayDetailPage = lazy(async () => ({
  default: (await import('./NatGatewayDetailPage')).NatGatewayDetailPage,
}));
const CreateNatGatewayPage = lazy(async () => ({
  default: (await import('./CreateNatGatewayPage')).CreateNatGatewayPage,
}));
const EditSecondaryAddressesPage = lazy(async () => ({
  default: (await import('./EditSecondaryAddressesPage')).EditSecondaryAddressesPage,
}));

export const natGatewaysRoutes = resourceRoutes({
  paths: natGatewayPaths,
  listTitle: 'NAT gateways',
  resourceType: 'NAT gateway',
  list: NatGatewayListPage,
  details: NatGatewayDetailPage,
  create: CreateNatGatewayPage,
  subpages: [
    {
      segment: EDIT_SECONDARY_SEGMENT,
      title: EDIT_SECONDARY_TITLE,
      component: EditSecondaryAddressesPage,
    },
  ],
});
