import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { subscriptionIdFromArn } from '../sns-format';
import { useDeleteSubscriptions } from '../sns-queries';

interface DeleteSubscriptionsModalProps {
  /** ARNs of confirmed subscriptions; pending ones have none and cannot be deleted. */
  subscriptionArns: string[];
  /** Called with the ARNs that were deleted, after the result is reported. */
  onDeleted: (deletedArns: string[]) => void;
  onDismiss: () => void;
}

function describeDeleted(deletedArns: string[]): string {
  if (deletedArns.length === 1) {
    return `Subscription ${subscriptionIdFromArn(deletedArns[0] ?? '')} deleted successfully.`;
  }
  return `${deletedArns.length} subscriptions deleted successfully.`;
}

/** Mount only while open. Built without a capture of the console dialog. */
export function DeleteSubscriptionsModal({
  subscriptionArns,
  onDeleted,
  onDismiss,
}: DeleteSubscriptionsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteSubscriptions = useDeleteSubscriptions();
  const isPlural = subscriptionArns.length > 1;
  const subscriptionIds = subscriptionArns.map(subscriptionIdFromArn);

  function confirmDelete(): void {
    deleteSubscriptions.mutate(subscriptionArns, {
      onSuccess: ({ deletedArns, failures }) => {
        if (deletedArns.length > 0) {
          notify({ type: 'success', content: describeDeleted(deletedArns) });
        }
        for (const failure of failures) {
          reportError(
            failure.error,
            `Failed to delete subscription ${subscriptionIdFromArn(failure.arn)}`,
          );
        }
        onDeleted(deletedArns);
      },
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header={isPlural ? 'Delete subscriptions' : 'Delete subscription'}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={deleteSubscriptions.isPending}
              onClick={confirmDelete}
            >
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="s">
        <Box variant="span">
          {isPlural
            ? `Are you sure you want to delete these ${subscriptionArns.length} subscriptions? `
            : 'Are you sure you want to delete this subscription? '}
          The endpoints stop receiving messages from the topic. You can&apos;t undo this action.
        </Box>
        <ul>
          {subscriptionIds.map((subscriptionId) => (
            <li key={subscriptionId}>
              <b>{subscriptionId}</b>
            </li>
          ))}
        </ul>
      </SpaceBetween>
    </Modal>
  );
}
