import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import type { DhcpOptionSetSummary } from './dhcp-option-sets-api';
import { useDeleteDhcpOptionSet } from './dhcp-option-sets-queries';

interface DeleteDhcpOptionSetModalProps {
  dhcpOptionsId: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

function DeleteDhcpOptionSetModal({
  dhcpOptionsId,
  onDismiss,
  onDeleted,
}: DeleteDhcpOptionSetModalProps) {
  return (
    <DeleteResourceModal
      resourceType="DHCP option set"
      name={dhcpOptionsId}
      deletion={useDeleteDhcpOptionSet()}
      variables={dhcpOptionsId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      A set that a VPC uses cannot be deleted.
    </DeleteResourceModal>
  );
}

export function dhcpOptionSetActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<DhcpOptionSetSummary>> {
  return [
    manageTagsAction((optionSet) => optionSet.dhcpOptionsId, ['dhcp-option-sets']),
    {
      id: 'delete',
      text: 'Delete DHCP option set',
      renderDialog: (optionSet, close) => (
        <DeleteDhcpOptionSetModal
          dhcpOptionsId={optionSet.dhcpOptionsId}
          onDismiss={close}
          onDeleted={onDeleted}
        />
      ),
    },
  ];
}
