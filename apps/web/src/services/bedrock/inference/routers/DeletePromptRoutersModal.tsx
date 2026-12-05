import { DeleteResourcesModal } from '../components/DeleteResourcesModal';
import { useDeletePromptRouters } from '../inference-queries';

interface DeletePromptRoutersModalProps {
  routers: readonly { arn: string; name: string }[];
  onDismiss: () => void;
  onDeleted: () => void;
}

const LABELS = ['prompt router', 'prompt routers'] as const;

export function DeletePromptRoutersModal({
  routers,
  onDismiss,
  onDeleted,
}: DeletePromptRoutersModalProps) {
  const deleteRouters = useDeletePromptRouters();
  return (
    <DeleteResourcesModal
      resources={routers.map((router) => ({ key: router.arn, name: router.name }))}
      labels={LABELS}
      title="Prompt router"
      isDeleting={deleteRouters.isPending}
      deleteResources={(arns) => deleteRouters.mutateAsync(arns)}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    />
  );
}
