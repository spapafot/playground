import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { natGatewayPaths } from '../vpc-paths';
import type { NatGatewaySummary } from './nat-gateways-api';
import { useDeleteNatGateway } from './nat-gateways-queries';
import { isUsable } from './nat-gateway-format';
import { EDIT_SECONDARY_SEGMENT, EDIT_SECONDARY_TITLE } from './nat-gateway-pages';

const NOT_AVAILABLE_REASON = 'The NAT gateway is not available.';
const ALREADY_DELETED_REASON = 'The NAT gateway is already deleted.';

interface DeleteNatGatewayModalProps {
  natGateway: NatGatewaySummary;
  onDismiss: () => void;
  onDeleted?: () => void;
}

function DeleteNatGatewayModal({ natGateway, onDismiss, onDeleted }: DeleteNatGatewayModalProps) {
  const deletion = useDeleteNatGateway();
  const isPublic = natGateway.connectivityType === 'public';
  return (
    <DeleteResourceModal
      resourceType="NAT gateway"
      name={natGateway.natGatewayId}
      deletion={deletion}
      variables={natGateway.natGatewayId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Routes that point to it stop working.{' '}
      {isPublic && 'Its Elastic IP addresses stay allocated to your account.'}
    </DeleteResourceModal>
  );
}

/** The Actions menu of the NAT gateways list and details, in the console's order. */
export function useNatGatewayActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<NatGatewaySummary>> {
  const navigate = useNavigate();
  return [
    {
      id: 'edit-secondary',
      text: EDIT_SECONDARY_TITLE,
      getDisabledReason: (gateway) =>
        gateway.state === 'available' ? undefined : NOT_AVAILABLE_REASON,
      onSelect: (gateway) =>
        navigate(natGatewayPaths.subpage(gateway.natGatewayId, EDIT_SECONDARY_SEGMENT)),
    },
    manageTagsAction((gateway) => gateway.natGatewayId, ['nat-gateways', 'vpcs']),
    {
      id: 'delete',
      text: 'Delete NAT gateway',
      getDisabledReason: (gateway) => (isUsable(gateway) ? undefined : ALREADY_DELETED_REASON),
      renderDialog: (gateway, close) => (
        <DeleteNatGatewayModal natGateway={gateway} onDismiss={close} onDeleted={onDeleted} />
      ),
    },
  ];
}
