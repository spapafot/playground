import { createResourceQueries } from '../resource-queries';
import { egressOnlyGatewaysApi } from './egress-only-gateways-api';

/** The routes to a deleted gateway stay, as blackholes. */
export const {
  useList: useEgressOnlyGateways,
  useOne: useEgressOnlyGateway,
  useCreate: useCreateEgressOnlyGateway,
  useDelete: useDeleteEgressOnlyGateway,
} = createResourceQueries({
  area: 'egress-only-gateways',
  api: egressOnlyGatewaysApi,
  alsoChanges: ['vpcs', 'route-tables'],
});
