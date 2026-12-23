import { createResourceQueries } from '../resource-queries';
import { useVpcMutation } from '../vpc-mutations';
import { transitGatewaysApi, type UpdateTransitGatewayInput } from './transit-gateways-api';

const AREA = 'transit-gateways';
const CHANGING_STATES: ReadonlySet<string | null> = new Set([
  'pending',
  'modifying',
  'deleting',
  'enabling',
  'disabling',
]);

export const {
  useList: useTransitGateways,
  useOne: useTransitGateway,
  useCreate: useCreateTransitGateway,
  useDelete: useDeleteTransitGateway,
} = createResourceQueries({
  area: AREA,
  api: transitGatewaysApi,
  // A gateway comes with a default route table, and takes its route tables along
  alsoChanges: ['transit-gateway-route-tables'],
  isChanging: ({ state, encryptionState }) =>
    CHANGING_STATES.has(state) || CHANGING_STATES.has(encryptionState),
});

export function useUpdateTransitGateway(id: string) {
  return useVpcMutation(
    (input: UpdateTransitGatewayInput) => transitGatewaysApi.update(id, input),
    {
      vpc: [AREA, 'transit-gateway-route-tables'],
    },
  );
}
