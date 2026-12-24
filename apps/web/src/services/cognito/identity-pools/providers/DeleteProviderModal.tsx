import Box from '@cloudscape-design/components/box';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
import type { ConnectedProvider, IdentityPoolDetail } from '../identity-pool-types';
import { useDeleteProvider } from '../identity-pools-queries';
import { providerName, sourceOf } from '../provider-sources';

interface DeleteProviderModalProps {
  pool: IdentityPoolDetail;
  provider: ConnectedProvider;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeleteProviderModal({
  pool,
  provider,
  onDismiss,
  onDeleted,
}: DeleteProviderModalProps) {
  const { notify } = useNotifications();
  const deleteProvider = useDeleteProvider(pool.id);
  const name = providerName(provider);

  function confirm(): void {
    deleteProvider.mutate(provider.key, {
      onSuccess: () => {
        notify({ type: 'success', content: `Identity provider ${name} deleted.` });
        onDeleted();
      },
    });
  }

  return (
    <FormModal
      header="Delete identity provider?"
      saveLabel="Delete"
      saving={deleteProvider.isPending}
      error={dialogFailure(deleteProvider.error, 'Failed to delete identity provider')}
      onSave={confirm}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        Users of <b>{name}</b> ({sourceOf(provider.kind).label}) can no longer get credentials from{' '}
        <b>{pool.name}</b>. Its role settings and its attributes for access control are deleted with
        it.
      </Box>
    </FormModal>
  );
}
