import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { DeleteDialog } from '../../components/DeleteDialog';
import { useDeleteConfigurationBundle } from '../tools-queries';
import type { ConfigurationBundleSummary } from '../tools-types';

interface DeleteBundleModalProps {
  bundle: Pick<ConfigurationBundleSummary, 'id' | 'name'>;
  onDismiss: () => void;
  onDeleted: () => void;
}

export function DeleteBundleModal({ bundle, onDismiss, onDeleted }: DeleteBundleModalProps) {
  const { id, name } = bundle;
  return (
    <DeleteDialog
      title={`Delete ${name}`}
      confirmationText="delete"
      fieldLabel="To confirm deletion, type 'delete' below."
      deletion={useDeleteConfigurationBundle()}
      variables={id}
      successText={`Configuration bundle ${name} deleted.`}
      failureTitle={`Failed to delete configuration bundle ${name}`}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      <SpaceBetween size="m">
        <Box>
          Permanently delete <strong>{name}</strong>?
        </Box>
        <Alert type="warning">
          This action deletes the configuration bundle and all associated configuration versions.
          The underlying resources (runtimes, gateways) will not be affected.
        </Alert>
      </SpaceBetween>
    </DeleteDialog>
  );
}
