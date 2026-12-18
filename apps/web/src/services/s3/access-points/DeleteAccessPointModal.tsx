import { DeleteResourceModal } from '../shared/DeleteResourceModal';
import { useDeleteAccessPoint } from './access-points-queries';

interface DeleteAccessPointModalProps {
  name: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeleteAccessPointModal({
  name,
  onDismiss,
  onDeleted,
}: DeleteAccessPointModalProps) {
  const deleteAccessPoint = useDeleteAccessPoint();

  return (
    <DeleteResourceModal
      resourceType="access point"
      resourceName={name}
      mutation={deleteAccessPoint}
      input={name}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Applications that use this access point or its alias lose access to the bucket. The bucket and
      its objects stay. This can&apos;t be undone.
    </DeleteResourceModal>
  );
}
