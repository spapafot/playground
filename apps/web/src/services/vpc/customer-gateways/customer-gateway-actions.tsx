import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { getGoneReason } from '../components/gone-resource';
import type { CustomerGatewaySummary } from './customer-gateways-api';
import { useDeleteCustomerGateway } from './customer-gateways-queries';

interface DeleteCustomerGatewayModalProps {
  gatewayId: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

function DeleteCustomerGatewayModal({
  gatewayId,
  onDismiss,
  onDeleted,
}: DeleteCustomerGatewayModalProps) {
  return (
    <DeleteResourceModal
      resourceType="customer gateway"
      name={gatewayId}
      deletion={useDeleteCustomerGateway()}
      variables={gatewayId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Delete the VPN connections that use it first.
    </DeleteResourceModal>
  );
}

export function customerGatewayActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<CustomerGatewaySummary>> {
  return [
    {
      ...manageTagsAction<CustomerGatewaySummary>(
        (gateway) => gateway.customerGatewayId,
        ['customer-gateways'],
      ),
      getDisabledReason: getGoneReason,
    },
    {
      id: 'delete',
      text: 'Delete customer gateway',
      getDisabledReason: getGoneReason,
      renderDialog: (gateway, close) => (
        <DeleteCustomerGatewayModal
          gatewayId={gateway.customerGatewayId}
          onDismiss={close}
          onDeleted={onDeleted}
        />
      ),
    },
  ];
}
