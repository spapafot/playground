import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { useDeleteAccessControl } from '../cloudfront-queries';
import type { OriginAccessControl } from '../cloudfront-types';

interface DeleteAccessControlModalProps {
  control: OriginAccessControl;
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeleteAccessControlModal({
  control,
  onDismiss,
  onDeleted,
}: DeleteAccessControlModalProps) {
  const deletion = useDeleteAccessControl();
  return (
    <DeleteResourceModal
      resourceType="origin access control"
      name={control.name}
      deletion={deletion}
      variables={control.id}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      A control that an origin of a distribution uses can&apos;t be deleted.
    </DeleteResourceModal>
  );
}
