import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { useDeleteFunction } from './function-queries';

interface DeleteFunctionModalProps {
  name: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeleteFunctionModal({ name, ...callbacks }: DeleteFunctionModalProps) {
  const deletion = useDeleteFunction();
  return (
    <DeleteResourceModal
      resourceType="function"
      name={name}
      deletion={deletion}
      variables={name}
      {...callbacks}
    >
      Both of its stages are deleted. A function that a distribution uses can&apos;t be deleted.
    </DeleteResourceModal>
  );
}
