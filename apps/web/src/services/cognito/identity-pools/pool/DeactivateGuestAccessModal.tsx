import Box from '@cloudscape-design/components/box';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
import type { IdentityPoolDetail } from '../identity-pool-types';
import { useSetGuestAccess } from '../identity-pools-queries';

/** Built without a capture. Mount it only while it is open. */
export function DeactivateGuestAccessModal({
  pool,
  onDismiss,
}: {
  pool: IdentityPoolDetail;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const setGuestAccess = useSetGuestAccess(pool.id);

  function deactivate(): void {
    setGuestAccess.mutate(
      { active: false },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Guest access deactivated.' });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Deactivate guest access?"
      saveLabel="Deactivate"
      saving={setGuestAccess.isPending}
      error={dialogFailure(setGuestAccess.error, 'Failed to deactivate guest access')}
      onSave={deactivate}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        Users who haven&apos;t signed in can no longer get credentials from <b>{pool.name}</b>. The
        guest role and the identities of guests stay.
      </Box>
    </FormModal>
  );
}
