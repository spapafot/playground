import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { getGoneReason, getNotAvailableReason } from '../components/gone-resource';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { transitGatewayAttachmentPaths } from '../vpc-paths';
import { MODIFY_SEGMENT, MODIFY_TITLE } from './attachment-pages';
import { type TransitGatewayAttachmentSummary, VPC_RESOURCE_TYPE } from './attachments-api';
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
  return resourceType === VPC_RESOURCE_TYPE
    ? undefined
    : 'Only VPC attachments can be changed here.';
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
      getDisabledReason: getGoneReason,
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
