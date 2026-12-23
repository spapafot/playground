import { createResourceQueries } from '../resource-queries';
import { useVpcMutation } from '../vpc-mutations';
import type { VpcQueryArea } from '../vpc-query-keys';
import { virtualPrivateGatewaysApi } from './virtual-private-gateways-api';

const AREA = 'virtual-private-gateways';
const CHANGING_STATES: ReadonlySet<string | null> = new Set([
  'pending',
  'deleting',
  'attaching',
  'detaching',
]);
/** Routes, edge associations and propagation end with the attachment. */
const ATTACHMENT_AREAS: readonly VpcQueryArea[] = [AREA, 'vpcs', 'route-tables'];

export const {
  useList: useVirtualPrivateGateways,
  useOne: useVirtualPrivateGateway,
  useCreate: useCreateVirtualPrivateGateway,
  useDelete: useDeleteVirtualPrivateGateway,
} = createResourceQueries({
  area: AREA,
  api: virtualPrivateGatewaysApi,
  isChanging: ({ state, attachmentState }) =>
    CHANGING_STATES.has(state) || CHANGING_STATES.has(attachmentState),
});

export function useAttachVirtualPrivateGateway() {
  return useVpcMutation(virtualPrivateGatewaysApi.attach, { vpc: ATTACHMENT_AREAS });
}

export function useDetachVirtualPrivateGateway() {
  return useVpcMutation(virtualPrivateGatewaysApi.detach, { vpc: ATTACHMENT_AREAS });
}
