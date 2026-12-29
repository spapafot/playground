import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import {
  type ReplicaRegionDraft,
  ReplicaRegionsEditor,
  REPLICATION_DOCUMENTATION_URL,
  toReplicaRegionInputs,
  validateReplicaRows,
} from '../components/ReplicaRegionsEditor';
import { regionName } from '../replica-regions';
import { secretsManagerApi } from '../secretsmanager-api';
import { useSecretsManagerMutation } from '../secretsmanager-queries';
import type { ReplicaRegionInput } from '../secretsmanager-types';
import { SecretModal } from './SecretModal';

function regionList(regions: readonly string[]): string {
  return regions.map(regionName).join(', ');
}

interface AddReplicasModalProps {
  secretName: string;
  existingRegions: readonly string[];
  onDismiss: () => void;
}

/** The step 2 Region rows; ReplicateSecretToRegions. */
export function AddReplicasModal({
  secretName,
  existingRegions,
  onDismiss,
}: AddReplicasModalProps) {
  const { notify } = useNotifications();
  const [rows, setRows] = useState<ReplicaRegionDraft[]>([{ region: '', kmsKeyId: null }]);
  const addReplicas = useSecretsManagerMutation(
    (regions: ReplicaRegionInput[]) => secretsManagerApi.addReplicas(secretName, regions),
    () => [secretName],
  );
  const isComplete = rows.length > 0 && validateReplicaRows(rows).every((error) => !error);

  function replicate(): void {
    const regions = toReplicaRegionInputs(rows);
    addReplicas.mutate(regions, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Secret ${secretName} is being replicated to ${regionList(regions.map((input) => input.region))}.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <SecretModal
      size="large"
      header="Replicate secret"
      primaryLabel="Replicate secret"
      primaryDisabled={!isComplete}
      loading={addReplicas.isPending}
      error={addReplicas.error}
      onPrimary={replicate}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        <Link external href={REPLICATION_DOCUMENTATION_URL}>
          Learn more
        </Link>{' '}
        in the User Guide.
      </Box>
      <FormField
        label="Choose a Region to create a read-only replica of your secret."
        description="Replica secrets contain the same secret value and metadata."
        stretch
      >
        <ReplicaRegionsEditor
          rows={rows}
          onChange={setRows}
          showErrors={false}
          existingRegions={existingRegions}
        />
      </FormField>
    </SecretModal>
  );
}

interface RemoveReplicasModalProps {
  secretName: string;
  regions: readonly string[];
  onDismiss: () => void;
  onRemoved: () => void;
}

/** RemoveRegionsFromReplication after a confirmation. */
export function RemoveReplicasModal({
  secretName,
  regions,
  onDismiss,
  onRemoved,
}: RemoveReplicasModalProps) {
  const { notify } = useNotifications();
  const removeReplicas = useSecretsManagerMutation(
    (removed: string[]) => secretsManagerApi.removeReplicas(secretName, removed),
    () => [secretName],
  );

  function confirmRemove(): void {
    removeReplicas.mutate([...regions], {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Removed the replicas of secret ${secretName} in ${regionList(regions)}.`,
        });
        onRemoved();
      },
    });
  }

  return (
    <SecretModal
      header="Remove replicas"
      primaryLabel="Remove"
      loading={removeReplicas.isPending}
      error={removeReplicas.error}
      onPrimary={confirmRemove}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        Remove the replicas of secret {secretName} in {regionList(regions)}? Secrets Manager deletes
        the replica secrets in these Regions.
      </Box>
    </SecretModal>
  );
}
