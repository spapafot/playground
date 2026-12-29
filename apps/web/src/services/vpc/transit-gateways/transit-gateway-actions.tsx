import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { getGoneReason, getNotAvailableReason } from '../components/gone-resource';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import {
  transitGatewayAttachmentPaths,
  transitGatewayPaths,
  VPC_SEARCH_PARAMS,
  vpcPaths,
} from '../vpc-paths';
import { MODIFY_SEGMENT, MODIFY_TITLE } from './transit-gateway-pages';
import type { TransitGatewaySummary } from './transit-gateways-api';
import { useDeleteTransitGateway } from './transit-gateways-queries';

interface DeleteDialogProps {
  gateway: TransitGatewaySummary;
  onDismiss: () => void;
  onDeleted?: () => void;
}

function DeleteDialog({ gateway, onDismiss, onDeleted }: DeleteDialogProps) {
  return (
    <DeleteResourceModal
      resourceType="transit gateway"
      name={gateway.transitGatewayId}
      deletion={useDeleteTransitGateway()}
      variables={gateway.transitGatewayId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Its route tables are deleted too. Delete its attachments and its VPN connections first.
    </DeleteResourceModal>
  );
}

export function useTransitGatewayActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<TransitGatewaySummary>> {
  const navigate = useNavigate();
  return [
    {
      id: 'modify',
      text: MODIFY_TITLE,
      getDisabledReason: getNotAvailableReason,
      onSelect: (gateway) =>
        navigate(transitGatewayPaths.subpage(gateway.transitGatewayId, MODIFY_SEGMENT)),
    },
    {
      id: 'create-attachment',
      text: 'Create transit gateway attachment',
      getDisabledReason: getNotAvailableReason,
      onSelect: (gateway) =>
        navigate(
          transitGatewayAttachmentPaths.create({
            [VPC_SEARCH_PARAMS.transitGatewayId]: gateway.transitGatewayId,
          }),
        ),
    },
    {
      id: 'create-flow-log',
      text: 'Create flow log',
      getDisabledReason: getNotAvailableReason,
      onSelect: (gateway) => navigate(vpcPaths.createFlowLog([gateway.transitGatewayId])),
    },
    {
      ...manageTagsAction<TransitGatewaySummary>(
        (gateway) => gateway.transitGatewayId,
        ['transit-gateways'],
      ),
      getDisabledReason: getGoneReason,
    },
    {
      id: 'delete',
      text: 'Delete transit gateway',
      getDisabledReason: getGoneReason,
      renderDialog: (gateway, close) => (
        <DeleteDialog gateway={gateway} onDismiss={close} onDeleted={onDeleted} />
      ),
    },
  ];
}
