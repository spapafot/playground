import { freshData } from '../../../api/fresh-data';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { LoadingState } from '../../../components/LoadingState';
import { EditDescriptionModal } from '../components/EditDescriptionModal';
import { DESCRIPTION_CONSTRAINT, MAX_DESCRIPTION_LENGTH } from './capacity-form';
import {
  capacityKeys,
  useAttachedAgentVersions,
  useCapacityProvider,
  useDeleteCapacityProvider,
  useUpdateCapacityProvider,
} from './capacity-queries';
import type { CapacityProviderSummary } from './capacity-types';

interface DeleteCapacityProviderModalProps {
  provider: Pick<CapacityProviderSummary, 'id' | 'name'>;
  onDismiss: () => void;
  onDeleted?: () => void;
}

/** The service keeps a capacity provider while any version of an agent names it. Names repeat. */
export function DeleteCapacityProviderModal({
  provider,
  onDismiss,
  onDeleted,
}: DeleteCapacityProviderModalProps) {
  const { data: versions = [] } = useAttachedAgentVersions(provider.id);
  const agentIds = [...new Set(versions.map(({ agentId }) => agentId))];

  return (
    <DeleteResourceModal
      resourceType="capacity provider"
      name={provider.name}
      deletion={useDeleteCapacityProvider()}
      variables={provider.id}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Its ID is {provider.id}.{' '}
      {agentIds.length > 0 &&
        `Versions of these agents use it: ${agentIds.join(', ')}. Delete the agents first: a capacity provider in use can't be deleted.`}
    </DeleteResourceModal>
  );
}

/** The list does not tell the description, so the dialog reads the capacity provider itself. */
export function EditCapacityProviderModal({
  id,
  onDismiss,
}: {
  id: string;
  onDismiss: () => void;
}) {
  const query = useCapacityProvider(id);
  const updateProvider = useUpdateCapacityProvider(id);
  const provider = freshData(query);

  if (!provider) {
    return (
      <FormModal
        header="Edit capacity provider"
        saving={false}
        saveDisabled
        error={dialogFailure(query.error, 'Failed to load the capacity provider')}
        onSave={onDismiss}
        onDismiss={onDismiss}
      >
        {!query.error && <LoadingState text="Loading capacity provider" />}
      </FormModal>
    );
  }
  return (
    <EditDescriptionModal
      resourceType="capacity provider"
      resource={provider}
      queryKey={capacityKeys.provider(id)}
      saving={updateProvider}
      maxLength={MAX_DESCRIPTION_LENGTH}
      constraintText={DESCRIPTION_CONSTRAINT}
      onDismiss={onDismiss}
    />
  );
}
