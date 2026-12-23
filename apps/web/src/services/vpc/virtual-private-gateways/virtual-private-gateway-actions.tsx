import Box from '@cloudscape-design/components/box';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ActionDialog } from '../components/ActionDialog';
import { getGoneReason } from '../components/gone-resource';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { virtualPrivateGatewayPaths } from '../vpc-paths';
import { ATTACH_SEGMENT, ATTACH_TITLE } from './virtual-private-gateway-pages';
import type { VirtualPrivateGatewaySummary } from './virtual-private-gateways-api';
import {
  useDeleteVirtualPrivateGateway,
  useDetachVirtualPrivateGateway,
} from './virtual-private-gateways-queries';

const DETACH_TITLE = 'Detach from VPC';

interface GatewayDialogProps {
  gateway: VirtualPrivateGatewaySummary;
  onDismiss: () => void;
}

function DetachDialog({ gateway, onDismiss }: GatewayDialogProps) {
  const { virtualPrivateGatewayId: id, vpcId } = gateway;
  return (
    <ActionDialog
      title={DETACH_TITLE}
      confirmLabel="Detach virtual private gateway"
      action={useDetachVirtualPrivateGateway()}
      toInput={() => id}
      successText={`Virtual private gateway ${id} was detached from ${vpcId}.`}
      failureHeader={`Failed to detach ${id}`}
      onDismiss={onDismiss}
    >
      <Box>
        Detach {id} from {vpcId}? The routes through the gateway stop working, and the route tables
        of the VPC no longer get its routes.
      </Box>
    </ActionDialog>
  );
}

function DeleteDialog({
  gateway,
  onDismiss,
  onDeleted,
}: GatewayDialogProps & { onDeleted?: () => void }) {
  return (
    <DeleteResourceModal
      resourceType="virtual private gateway"
      name={gateway.virtualPrivateGatewayId}
      deletion={useDeleteVirtualPrivateGateway()}
      variables={gateway.virtualPrivateGatewayId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Delete the VPN connections that use it first.
    </DeleteResourceModal>
  );
}

export function useVirtualPrivateGatewayActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<VirtualPrivateGatewaySummary>> {
  const navigate = useNavigate();
  return [
    {
      id: 'attach',
      text: ATTACH_TITLE,
      getDisabledReason: (gateway) =>
        getGoneReason(gateway) ??
        (gateway.vpcId === null ? undefined : `It is attached to ${gateway.vpcId}.`),
      onSelect: (gateway) =>
        navigate(
          virtualPrivateGatewayPaths.subpage(gateway.virtualPrivateGatewayId, ATTACH_SEGMENT),
        ),
    },
    {
      id: 'detach',
      text: DETACH_TITLE,
      getDisabledReason: (gateway) =>
        getGoneReason(gateway) ??
        (gateway.vpcId === null ? 'It is not attached to a VPC.' : undefined),
      renderDialog: (gateway, close) => <DetachDialog gateway={gateway} onDismiss={close} />,
    },
    {
      ...manageTagsAction<VirtualPrivateGatewaySummary>(
        (gateway) => gateway.virtualPrivateGatewayId,
        ['virtual-private-gateways'],
      ),
      getDisabledReason: getGoneReason,
    },
    {
      id: 'delete',
      text: 'Delete virtual private gateway',
      getDisabledReason: (gateway) =>
        getGoneReason(gateway) ??
        (gateway.vpcId === null ? undefined : `Detach it from ${gateway.vpcId} first.`),
      renderDialog: (gateway, close) => (
        <DeleteDialog gateway={gateway} onDismiss={close} onDeleted={onDeleted} />
      ),
    },
  ];
}
