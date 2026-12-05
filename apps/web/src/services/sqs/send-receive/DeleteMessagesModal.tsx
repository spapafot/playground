import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { ApiError, apiClient } from '../../../api/client';
import type { ReceivedMessage } from '../../../api/types';
import { useNotifications, useReportError } from '../../../shell/notifications';

interface DeleteMessagesModalProps {
  queueName: string;
  messages: ReadonlyArray<ReceivedMessage>;
  /** Called with the ids of the messages that were deleted from the queue. */
  onDeleted: (messageIds: string[]) => void;
  onDismiss: () => void;
}

function describeCount(count: number): string {
  return count === 1 ? '1 message' : `${count} messages`;
}

export function DeleteMessagesModal({
  queueName,
  messages,
  onDeleted,
  onDismiss,
}: DeleteMessagesModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [isDeleting, setIsDeleting] = useState(false);

  async function deleteMessages(): Promise<void> {
    setIsDeleting(true);
    const results = await Promise.allSettled(
      messages.map((message) => apiClient.deleteMessage(queueName, message.receiptHandle)),
    );
    const deletedIds = messages
      .filter((_message, index) => results[index]?.status === 'fulfilled')
      .map((message) => message.messageId);
    const firstFailure = results.find((result) => result.status === 'rejected');

    if (deletedIds.length > 0) {
      notify({ type: 'success', content: `${describeCount(deletedIds.length)} deleted.` });
    }
    if (firstFailure && firstFailure.reason instanceof ApiError) {
      reportError(firstFailure.reason, 'Failed to delete messages');
    }
    setIsDeleting(false);
    onDeleted(deletedIds);
    onDismiss();
  }

  return (
    <Modal
      visible
      header="Delete messages"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={isDeleting} onClick={() => void deleteMessages()}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Are you sure you want to delete {describeCount(messages.length)} from the queue{' '}
      <b>{queueName}</b>? You can't undo this action.
    </Modal>
  );
}
