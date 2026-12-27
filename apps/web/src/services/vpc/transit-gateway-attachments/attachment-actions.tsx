import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { getGoneReason, getNotAvailableReason } from '../components/gone-resource';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { transitGatewayAttachmentPaths } from '../vpc-paths';
import { MODIFY_SEGMENT, MODIFY_TITLE } from './attachment-pages';
import {
  type TransitGatewayAttachmentSummary,
  VPC_RESOURCE_TYPE,
  VPN_RESOURCE_TYPE,
} from './attachments-api';
import { useDeleteTransitGatewayAttachment } from './attachments-queries';

interface DeleteDialogProps {
  attachment: TransitGatewayAttachmentSummary;
  onDismiss: () => void;
  onDeleted?: () => void;
}

function DeleteDialog({ attachment, onDismiss, onDeleted }: DeleteDialogProps) {
  return (
    <DeleteResourceModal
      resourceType="transit gateway attachment"
      name={attachment.attachmentId}
      deletion={useDeleteTransitGatewayAttachment()}
      variables={attachment.attachmentId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      {`The VPC ${attachment.resourceId} no longer reaches the other networks of the transit gateway. Static routes to the attachment stay in the route tables.`}
    </DeleteResourceModal>
  );
}

function getOtherTypeReason({ resourceType }: TransitGatewayAttachmentSummary) {
  if (resourceType === VPC_RESOURCE_TYPE) return undefined;
  return resourceType === VPN_RESOURCE_TYPE
    ? 'The attachment belongs to its VPN connection, and is deleted with it.'
    : 'Only VPC attachments can be changed here.';
}

export function getTagsDisabledReason({
  resourceType,
}: TransitGatewayAttachmentSummary): string | undefined {
  return resourceType === VPN_RESOURCE_TYPE
    ? "The emulator can't tag the attachment of a VPN connection."
    : undefined;
}

export function useAttachmentActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<TransitGatewayAttachmentSummary>> {
  const navigate = useNavigate();
  return [
    {
      id: 'modify',
      text: MODIFY_TITLE,
      getDisabledReason: (attachment) =>
        getNotAvailableReason(attachment) ?? getOtherTypeReason(attachment),
      onSelect: (attachment) =>
        navigate(transitGatewayAttachmentPaths.subpage(attachment.attachmentId, MODIFY_SEGMENT)),
    },
    {
      ...manageTagsAction<TransitGatewayAttachmentSummary>(
        (attachment) => attachment.attachmentId,
        ['transit-gateway-attachments'],
      ),
      getDisabledReason: (attachment) =>
        getGoneReason(attachment) ?? getTagsDisabledReason(attachment),
    },
    {
      id: 'delete',
      text: 'Delete transit gateway attachment',
      getDisabledReason: (attachment) =>
        getGoneReason(attachment) ?? getOtherTypeReason(attachment),
      renderDialog: (attachment, close) => (
        <DeleteDialog attachment={attachment} onDismiss={close} onDeleted={onDeleted} />
      ),
    },
  ];
}
