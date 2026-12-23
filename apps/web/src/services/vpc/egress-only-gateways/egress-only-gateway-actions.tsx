import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import type { EgressOnlyGatewaySummary } from './egress-only-gateways-api';
import { useDeleteEgressOnlyGateway } from './egress-only-gateways-queries';

interface DeleteEgressOnlyGatewayModalProps {
  gatewayId: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

function DeleteEgressOnlyGatewayModal({
  gatewayId,
  onDismiss,
  onDeleted,
}: DeleteEgressOnlyGatewayModalProps) {
  return (
    <DeleteResourceModal
      resourceType="egress-only internet gateway"
      name={gatewayId}
      deletion={useDeleteEgressOnlyGateway()}
      variables={gatewayId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Routes that point to it stop working.
    </DeleteResourceModal>
  );
}

export function egressOnlyGatewayActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<EgressOnlyGatewaySummary>> {
  return [
    manageTagsAction((gateway) => gateway.egressOnlyInternetGatewayId, ['egress-only-gateways']),
    {
      id: 'delete',
      text: 'Delete egress-only internet gateway',
      renderDialog: (gateway, close) => (
        <DeleteEgressOnlyGatewayModal
          gatewayId={gateway.egressOnlyInternetGatewayId}
          onDismiss={close}
          onDeleted={onDeleted}
        />
      ),
    },
  ];
}
