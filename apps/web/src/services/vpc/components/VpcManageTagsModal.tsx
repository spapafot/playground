import { useQueryClient } from '@tanstack/react-query';

import { ManageTagsModal } from '../../ec2/components/ManageTagsModal';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import { invalidateVpcAreas, type VpcQueryArea } from '../vpc-query-keys';

interface VpcManageTagsModalProps {
  /** A vpc-, subnet-, rtb- or igw- ID. */
  resourceId: string;
  tags: readonly Ec2Tag[];
  /** VPC areas whose lists or details show these tags (the Name column, a Tags tab). */
  invalidates: readonly VpcQueryArea[];
  onDismiss: () => void;
}

/**
 * EC2's "Manage tags" modal (PUT /api/ec2/tags/:resourceId) for VPC resources. It refreshes
 * EC2's network pickers itself; the VPC areas are refreshed when it closes, after a save or a
 * cancel (a refetch after a cancel is harmless).
 */
export function VpcManageTagsModal({
  resourceId,
  tags,
  invalidates,
  onDismiss,
}: VpcManageTagsModalProps) {
  const queryClient = useQueryClient();
  return (
    <ManageTagsModal
      resourceId={resourceId}
      tags={tags}
      invalidates={['network']}
      onDismiss={() => {
        void invalidateVpcAreas(queryClient, invalidates);
        onDismiss();
      }}
    />
  );
}
