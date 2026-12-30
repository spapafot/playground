import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { cloudFrontApi } from '../cloudfront-api';
import {
  cloudFrontKeys,
  useDeleteDistribution,
  useDistributionChange,
} from '../cloudfront-queries';
import type { Distribution } from '../cloudfront-types';

type Target = Pick<Distribution, 'id' | 'isEnabled' | 'status'>;

const DEPLOYED = 'Deployed';

interface DialogProps {
  id: string;
  onDismiss: () => void;
}

function useSetEnabled() {
  return useDistributionChange(({ id, isEnabled }: Pick<Target, 'id' | 'isEnabled'>) =>
    cloudFrontApi.setEnabled(id, isEnabled),
  );
}

function DisableModal({ id, onDismiss }: DialogProps) {
  const { notify } = useNotifications();
  const setEnabled = useSetEnabled();
  return (
    <FormModal
      header="Disable distribution?"
      saveLabel="Disable"
      saving={setEnabled.isPending}
      error={dialogFailure(setEnabled.error, 'Failed to disable distribution')}
      onDismiss={onDismiss}
      onSave={() =>
        setEnabled.mutate(
          { id, isEnabled: false },
          {
            onSuccess: () => {
              notify({ type: 'success', content: `Distribution ${id} was disabled.` });
              onDismiss();
            },
          },
        )
      }
    >
      <SpaceBetween size="s">
        <span>
          Are you sure you want to disable this 1 distribution? When it&apos;s disabled, the
          distribution is offline and cannot respond to requests. You can enable the distribution
          later to restore it.
        </span>
        <Box fontWeight="bold">{id}</Box>
      </SpaceBetween>
    </FormModal>
  );
}

function DeleteModal({ id, onDismiss, onDeleted }: DialogProps & { onDeleted?: () => void }) {
  const { notify } = useNotifications();
  const queryClient = useQueryClient();
  const deletion = useDeleteDistribution();

  function dismiss(): void {
    onDismiss();
    if (deletion.isError) {
      void queryClient.invalidateQueries({ queryKey: cloudFrontKeys.distribution(id) });
    }
  }

  return (
    <FormModal
      header="Delete distribution?"
      saveLabel="Delete"
      saving={deletion.isPending}
      error={dialogFailure(deletion.error, 'Failed to delete distribution')}
      onDismiss={dismiss}
      onSave={() =>
        deletion.mutate(id, {
          onSuccess: () => {
            notify({ type: 'success', content: `Distribution ${id} was deleted.` });
            onDismiss();
            onDeleted?.();
          },
        })
      }
    >
      <SpaceBetween size="s">
        <span>Are you sure you want to permanently delete this distribution?</span>
        <Box fontWeight="bold">{id}</Box>
      </SpaceBetween>
    </FormModal>
  );
}

function reasonNotToDelete({ isEnabled, status }: Target): string | undefined {
  if (isEnabled) return 'Disable the distribution before you delete it.';
  return status === DEPLOYED ? undefined : 'Wait until the change of the distribution is deployed.';
}

interface DistributionActionsProps {
  /** Nothing when no row of the list is selected. */
  distribution: Target | undefined;
  onDeleted?: () => void;
}

/** "Enable", "Disable" and "Delete", for the list and for the page of a distribution. */
export function DistributionActions({ distribution, onDeleted }: DistributionActionsProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setEnabled = useSetEnabled();
  // The refreshed list drops the row before the dialog closes, so the dialog has its own ID
  const [dialog, setDialog] = useState<{ kind: 'disable' | 'delete'; id: string } | null>(null);

  const notToDelete = distribution && reasonNotToDelete(distribution);

  function enable({ id }: Target): void {
    setEnabled.mutate(
      { id, isEnabled: true },
      {
        onSuccess: () => notify({ type: 'success', content: `Distribution ${id} was enabled.` }),
        onError: (error) => reportError(error, 'Failed to enable distribution'),
      },
    );
  }

  return (
    <>
      <SpaceBetween direction="horizontal" size="xs">
        <Button
          disabled={!distribution || distribution.isEnabled}
          loading={setEnabled.isPending}
          onClick={() => distribution && enable(distribution)}
        >
          Enable
        </Button>
        <Button
          disabled={!distribution?.isEnabled}
          onClick={() => distribution && setDialog({ kind: 'disable', id: distribution.id })}
        >
          Disable
        </Button>
        <Button
          disabled={!distribution || notToDelete !== undefined}
          disabledReason={notToDelete}
          onClick={() => distribution && setDialog({ kind: 'delete', id: distribution.id })}
        >
          Delete
        </Button>
      </SpaceBetween>
      {dialog?.kind === 'disable' && (
        <DisableModal id={dialog.id} onDismiss={() => setDialog(null)} />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteModal id={dialog.id} onDismiss={() => setDialog(null)} onDeleted={onDeleted} />
      )}
    </>
  );
}
