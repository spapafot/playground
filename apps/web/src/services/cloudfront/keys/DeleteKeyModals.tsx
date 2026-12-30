import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { useDeleteKeyGroup, useDeletePublicKey } from './key-queries';

interface DeleteKeyModalProps {
  /** As it was when the dialog opened: the list drops the row before the dialog closes. */
  resource: { id: string; name: string };
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeletePublicKeyModal({ resource, ...callbacks }: DeleteKeyModalProps) {
  return (
    <DeleteResourceModal
      resourceType="public key"
      name={resource.name}
      deletion={useDeletePublicKey()}
      variables={resource.id}
      {...callbacks}
    />
  );
}

export function DeleteKeyGroupModal({ resource, ...callbacks }: DeleteKeyModalProps) {
  return (
    <DeleteResourceModal
      resourceType="key group"
      name={resource.name}
      deletion={useDeleteKeyGroup()}
      variables={resource.id}
      {...callbacks}
    />
  );
}
