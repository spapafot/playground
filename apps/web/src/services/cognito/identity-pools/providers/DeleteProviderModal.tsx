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

/** The other app clients of the same user pool, which still give its users credentials. */
function otherAppClientsOf(pool: IdentityPoolDetail, provider: ConnectedProvider): string[] {
  if (provider.kind !== 'cognito') return [];
  return pool.providers.flatMap((other) =>
    other.kind === 'cognito' &&
    other.userPoolId === provider.userPoolId &&
    other.clientId !== provider.clientId
      ? [other.clientId]
      : [],
  );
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
  const name =
    provider.kind === 'cognito'
      ? `${provider.userPoolId}, app client ${provider.clientId}`
      : providerName(provider);
  const otherClientIds = otherAppClientsOf(pool, provider);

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
        {provider.kind === 'cognito' ? (
          <>
            Users who sign in to user pool <b>{provider.userPoolId}</b> with app client{' '}
            <b>{provider.clientId}</b>
          </>
        ) : (
          <>
            Users of <b>{name}</b> ({sourceOf(provider.kind).label})
          </>
        )}{' '}
        can no longer get credentials from <b>{pool.name}</b>.{' '}
        {otherClientIds.length === 0
          ? 'Its role settings and its attributes for access control are deleted with it.'
          : 'Its role settings are deleted with it.'}
      </Box>
      {otherClientIds.length > 0 && (
        <Box variant="p">
          The user pool stays connected through{' '}
          {otherClientIds.length === 1 ? 'app client' : 'app clients'}{' '}
          <b>{otherClientIds.join(', ')}</b>, with the attributes for access control that all its
          app clients share.
        </Box>
      )}
    </FormModal>
  );
}
