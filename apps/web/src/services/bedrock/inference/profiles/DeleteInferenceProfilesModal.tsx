import { DeleteResourcesModal } from '../components/DeleteResourcesModal';
import { useDeleteInferenceProfiles } from '../inference-queries';

interface DeleteInferenceProfilesModalProps {
  profiles: readonly { id: string; name: string }[];
  onDismiss: () => void;
  onDeleted: () => void;
}

const LABELS = ['inference profile', 'inference profiles'] as const;

export function DeleteInferenceProfilesModal({
  profiles,
  onDismiss,
  onDeleted,
}: DeleteInferenceProfilesModalProps) {
  const deleteProfiles = useDeleteInferenceProfiles();
  return (
    <DeleteResourcesModal
      resources={profiles.map((profile) => ({ key: profile.id, name: profile.name }))}
      labels={LABELS}
      title="Inference profile"
      isDeleting={deleteProfiles.isPending}
      deleteResources={(ids) => deleteProfiles.mutateAsync(ids)}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    />
  );
}
