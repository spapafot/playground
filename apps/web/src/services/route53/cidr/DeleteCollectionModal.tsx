import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import type { CidrCollection } from '../route53-types';
import { useDeleteCidrCollection } from './cidr-queries';

interface DeleteCollectionModalProps {
  collection: CidrCollection;
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeleteCollectionModal({
  collection,
  onDismiss,
  onDeleted,
}: DeleteCollectionModalProps) {
  const deletion = useDeleteCidrCollection();
  return (
    <DeleteResourceModal
      resourceType="CIDR collection"
      name={collection.name}
      deletion={deletion}
      variables={collection.id}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Its CIDR locations are deleted too. Records that use it stay, but every client gets the answer
      of the default record.
    </DeleteResourceModal>
  );
}
