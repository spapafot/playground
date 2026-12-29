import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { listAddedEndpointNames } from '../runtime-api';
import { useDeleteAgentRuntime } from '../runtime-queries';

const CONFIRMATION_TEXT = 'delete';
const HTTP_CONFLICT = 409;

interface DeleteAgentModalProps {
  agent: { id: string; name: string };
  onDismiss: () => void;
  onDeleted: () => void;
}

/**
 * The dialog that the console has for a harness, which is in the same list. The emulator refuses an
 * agent that still has endpoints besides DEFAULT (409); the dialog then names them and offers to
 * delete them first. Mount it only while it is open.
 */
export function DeleteAgentModal({ agent, onDismiss, onDeleted }: DeleteAgentModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteRuntime = useDeleteAgentRuntime();
  const [blockingEndpoints, setBlockingEndpoints] = useState<string[] | null>(null);
  const [isListingEndpoints, setIsListingEndpoints] = useState(false);

  async function showBlockingEndpoints(): Promise<void> {
    setIsListingEndpoints(true);
    try {
      setBlockingEndpoints(await listAddedEndpointNames(agent.id));
    } catch (error) {
      reportError(error as ApiError, `Failed to delete agent ${agent.name}`);
      onDismiss();
    } finally {
      setIsListingEndpoints(false);
    }
  }

  function confirmDelete(): void {
    const withEndpoints = blockingEndpoints !== null;
    deleteRuntime.mutate(
      { id: agent.id, withEndpoints },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Agent ${agent.name} deleted.` });
          onDeleted();
        },
        onError: (error) => {
          if (error.status === HTTP_CONFLICT && !withEndpoints) {
            void showBlockingEndpoints();
            return;
          }
          reportError(error, `Failed to delete agent ${agent.name}`);
          onDismiss();
        },
      },
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${agent.name}?`}
      confirmationText={CONFIRMATION_TEXT}
      otherConfirmationText={agent.name}
      fieldLabel={`To confirm deletion, type the agent name or "${CONFIRMATION_TEXT}".`}
      confirmLabel={blockingEndpoints ? 'Delete endpoints and agent' : 'Delete'}
      loading={deleteRuntime.isPending || isListingEndpoints}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <span>
          Delete the agent <b>{agent.name}</b> and all its versions? You can&apos;t undo this
          action.
        </span>
        {blockingEndpoints && (
          <Alert
            type="warning"
            header="This agent has endpoints that must be deleted before the agent can be removed."
          >
            Endpoints: {blockingEndpoints.join(', ') || EMPTY_VALUE}. Choose &quot;Delete endpoints
            and agent&quot; to delete them first.
          </Alert>
        )}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
