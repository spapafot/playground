import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';

import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { eventbridgePaths } from '../eventbridge-paths';
import { useDeleteEventBus, useRules } from '../eventbridge-queries';

const CONFIRMATION_TEXT = 'delete';
const RULES_TAB_ID = 'rules';

interface DeleteEventBusModalProps {
  eventBusName: string;
  onDismiss: () => void;
  onDeleted: () => void;
}

function formatRuleCount(ruleCount: number): string {
  return ruleCount === 1 ? '1 rule' : `${ruleCount} rules`;
}

/**
 * The typed confirmation of TypedConfirmationModal, plus a guard: the emulator refuses to
 * delete a bus that still has rules, so "Delete" stays disabled until they are gone.
 * Mount it only while it is open.
 */
export function DeleteEventBusModal({
  eventBusName,
  onDismiss,
  onDeleted,
}: DeleteEventBusModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteEventBus = useDeleteEventBus();
  const { data: rules, isPending: isCheckingRules } = useRules(eventBusName);
  const [typedText, setTypedText] = useState('');

  const ruleCount = rules?.length ?? 0;
  const isConfirmed = typedText.trim().toLowerCase() === CONFIRMATION_TEXT;
  const canDelete = isConfirmed && !isCheckingRules && ruleCount === 0;

  function confirm(): void {
    if (!canDelete || deleteEventBus.isPending) {
      return;
    }
    deleteEventBus.mutate(eventBusName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Event bus ${eventBusName} was deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, 'Failed to delete event bus'),
      onSettled: onDismiss,
    });
  }

  // Lets Enter in the text field confirm, like the primary button
  function submit(event: FormEvent): void {
    event.preventDefault();
    confirm();
  }

  return (
    <Modal
      visible
      header="Delete event bus"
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
              disabled={!canDelete}
              loading={deleteEventBus.isPending}
              onClick={confirm}
            >
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={submit}>
        <SpaceBetween size="m">
          {ruleCount > 0 && (
            <Alert type="warning">
              This event bus has {formatRuleCount(ruleCount)}. Delete its rules before you delete
              the event bus.{' '}
              <RouterLink href={eventbridgePaths.eventBus(eventBusName, RULES_TAB_ID)}>
                View rules
              </RouterLink>
            </Alert>
          )}
          <Box variant="span">
            Delete event bus <b>{eventBusName}</b>? This action can&apos;t be undone.
          </Box>
          <FormField label={`To confirm deletion, type "${CONFIRMATION_TEXT}".`}>
            <Input
              value={typedText}
              placeholder={CONFIRMATION_TEXT}
              ariaRequired
              autoComplete={false}
              onChange={({ detail }) => setTypedText(detail.value)}
            />
          </FormField>
        </SpaceBetween>
      </form>
    </Modal>
  );
}
