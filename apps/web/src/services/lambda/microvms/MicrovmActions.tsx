import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { useChangeMicrovmState, type MicrovmAction, type MicrovmSummary } from './microvms-api';

const ACTION_DONE: Record<MicrovmAction, string> = {
  suspend: 'is suspending',
  resume: 'is resuming',
  terminate: 'is terminating',
};

/** Suspend, Resume and Terminate for the chosen MicroVM, as its state allows. */
export function MicrovmActions({ microvm }: { microvm: MicrovmSummary | null }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const changeState = useChangeMicrovmState();
  const [terminating, setTerminating] = useState<string | null>(null);
  const state = microvm?.state;

  function run(id: string, action: MicrovmAction): void {
    changeState.mutate(
      { id, action },
      {
        onSuccess: () =>
          notify({ type: 'success', content: `The MicroVM ${id} ${ACTION_DONE[action]}.` }),
        onError: (error) => reportError(error, `Failed to ${action} the MicroVM ${id}`),
        onSettled: () => setTerminating(null),
      },
    );
  }

  return (
    <>
      <SpaceBetween direction="horizontal" size="xs">
        <Button
          disabled={state !== 'RUNNING'}
          onClick={() => microvm && run(microvm.id, 'suspend')}
        >
          Suspend
        </Button>
        <Button
          disabled={state !== 'SUSPENDED'}
          onClick={() => microvm && run(microvm.id, 'resume')}
        >
          Resume
        </Button>
        <Button
          disabled={!microvm || state === 'TERMINATED' || state === 'TERMINATING'}
          onClick={() => setTerminating(microvm?.id ?? null)}
        >
          Terminate
        </Button>
      </SpaceBetween>
      {terminating && (
        <ConfirmModal
          title="Terminate MicroVM"
          confirmLabel="Terminate"
          loading={changeState.isPending}
          onDismiss={() => setTerminating(null)}
          onConfirm={() => run(terminating, 'terminate')}
        >
          Terminate the MicroVM <b>{terminating}</b>? Its memory and disk are lost. You can&apos;t
          undo this action.
        </ConfirmModal>
      )}
    </>
  );
}
