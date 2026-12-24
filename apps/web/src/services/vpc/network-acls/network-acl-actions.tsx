import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { networkAclPaths } from '../vpc-paths';
import { EDIT_RULES_PAGES, EDIT_SUBNETS_PAGE } from './network-acl-pages';
import type { NetworkAclSummary } from './network-acls-api';
import { useDeleteNetworkAcl } from './network-acls-queries';

function deleteBlocker(networkAcl: NetworkAclSummary): string | undefined {
  if (networkAcl.isDefault) return 'The default network ACL of a VPC cannot be deleted.';
  if (networkAcl.subnetIds.length > 0) {
    return 'Move its subnets to another network ACL before you delete it.';
  }
  return undefined;
}

interface DeleteNetworkAclModalProps {
  networkAclId: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

function DeleteNetworkAclModal({ networkAclId, onDismiss, onDeleted }: DeleteNetworkAclModalProps) {
  const deletion = useDeleteNetworkAcl();
  return (
    <DeleteResourceModal
      resourceType="network ACL"
      name={networkAclId}
      deletion={deletion}
      variables={networkAclId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    />
  );
}

/** The Actions menu of the network ACLs list and details, in the console's order. */
export function useNetworkAclActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<NetworkAclSummary>> {
  const navigate = useNavigate();
  const pages = [EDIT_RULES_PAGES.inbound, EDIT_RULES_PAGES.outbound, EDIT_SUBNETS_PAGE];
  return [
    ...pages.map(({ segment, title }) => ({
      id: segment,
      text: title,
      onSelect: ({ networkAclId }: NetworkAclSummary) =>
        navigate(networkAclPaths.subpage(networkAclId, segment)),
    })),
    manageTagsAction((networkAcl) => networkAcl.networkAclId, ['network-acls']),
    {
      id: 'delete',
      text: 'Delete network ACL',
      getDisabledReason: deleteBlocker,
      renderDialog: ({ networkAclId }, close) => (
        <DeleteNetworkAclModal
          networkAclId={networkAclId}
          onDismiss={close}
          onDeleted={onDeleted}
        />
      ),
    },
  ];
}
