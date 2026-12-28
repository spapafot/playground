import Box from '@cloudscape-design/components/box';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { type Dispatch, type ReactNode, type SetStateAction, useState } from 'react';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { ResourcePermissionsContainer } from '../components/ResourcePermissionsContainer';
import type { PolicyEdit } from '../policy-edit';
import { secretsManagerApi } from '../secretsmanager-api';
import { useSecretsManagerMutation } from '../secretsmanager-queries';
import type { PolicyInput, SecretDetail } from '../secretsmanager-types';
import { useSecretPolicyWhile } from './secret-policy-query';
import type { SecretRestrictions } from './secret-restrictions';
import { SecretModal } from './SecretModal';

function DeletePolicyModal({
  secretName,
  onDismiss,
}: {
  secretName: string;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const deletePolicy = useSecretsManagerMutation(
    () => secretsManagerApi.deletePolicy(secretName),
    () => [secretName],
  );

  function confirmDelete(): void {
    deletePolicy.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: `Resource policy of secret ${secretName} deleted.` });
        onDismiss();
      },
    });
  }

  return (
    <SecretModal
      header="Delete resource policy"
      primaryLabel="Delete"
      loading={deletePolicy.isPending}
      error={deletePolicy.error}
      onPrimary={confirmDelete}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        Delete the resource policy of secret {secretName}? The access it grants to other principals
        and accounts ends.
      </Box>
    </SecretModal>
  );
}

interface SecretPermissionsContainerProps {
  secret: SecretDetail;
  restrictions: SecretRestrictions;
  /** False while a deletion is being scheduled: the emulator refuses the policy of a marked secret. */
  canReadPolicy: boolean;
  /** The open editor, or null. The page holds it, so that another tab does not drop what is typed. */
  edit: PolicyEdit | null;
  onEditChange: Dispatch<SetStateAction<PolicyEdit | null>>;
}

export function SecretPermissionsContainer({
  secret,
  restrictions,
  canReadPolicy,
  edit,
  onEditChange,
}: SecretPermissionsContainerProps) {
  const { notify } = useNotifications();
  const isMarked = restrictions.deletionReason !== undefined;
  const policy = useSecretPolicyWhile(secret.name, canReadPolicy && !isMarked);
  const [isDeleting, setIsDeleting] = useState(false);
  const putPolicy = useSecretsManagerMutation(
    (input: PolicyInput) => secretsManagerApi.putPolicy(secret.name, input),
    () => [secret.name],
  );

  // A rejected promise shows its message inside the container's editor
  async function savePolicy(text: string, loaded: string | null): Promise<void> {
    await putPolicy.mutateAsync({ policy: text, loaded });
    notify({ type: 'success', content: `Resource policy of secret ${secret.name} saved.` });
  }

  let placeholder: ReactNode;
  if (isMarked) {
    placeholder = (
      <Box color="text-body-secondary">
        The resource policy can&apos;t be read while the secret is scheduled for deletion.
      </Box>
    );
  } else if (policy.error) {
    placeholder = (
      <ResourceErrorAlert
        error={policy.error}
        resourceLabel="resource policy"
        onRetry={() => void policy.refetch()}
      />
    );
  } else if (policy.isPending) {
    placeholder = <StatusIndicator type="loading">Loading resource policy</StatusIndicator>;
  }

  return (
    <>
      <ResourcePermissionsContainer
        policy={policy.data ?? null}
        secretName={secret.name}
        edit={edit}
        onEditChange={onEditChange}
        onSave={savePolicy}
        onRemove={() => setIsDeleting(true)}
        removeLabel="Delete"
        disabled={isMarked}
      >
        {placeholder}
      </ResourcePermissionsContainer>
      {isDeleting && (
        <DeletePolicyModal secretName={secret.name} onDismiss={() => setIsDeleting(false)} />
      )}
    </>
  );
}
