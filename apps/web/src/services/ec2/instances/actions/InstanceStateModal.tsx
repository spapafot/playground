import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { instanceLabel } from '../instance-rules';
import { useChangeInstanceState } from '../instances-queries';
import type { InstanceStateAction, InstanceSummary } from '../instances-types';

interface StateActionCopy {
  /** The modal header, for one instance and for several. */
  title: [one: string, several: string];
  question: string;
  confirmLabel: string;
  /** Text before the instance IDs in the success flash. */
  success: string;
  failure: string;
}

/** Built without a capture: the console's modals for these items were not captured. */
export const STATE_ACTION_COPY: Readonly<Record<InstanceStateAction, StateActionCopy>> = {
  stop: {
    title: ['Stop instance?', 'Stop instances?'],
    question: 'Are you sure you want to stop these instances?',
    confirmLabel: 'Stop',
    success: 'Successfully initiated stopping of',
    failure: 'Failed to stop instances',
  },
  start: {
    title: ['Start instance?', 'Start instances?'],
    question: 'Are you sure you want to start these instances?',
    confirmLabel: 'Start',
    success: 'Successfully initiated starting of',
    failure: 'Failed to start instances',
  },
  reboot: {
    title: ['Reboot instance?', 'Reboot instances?'],
    question: 'Are you sure you want to reboot these instances?',
    confirmLabel: 'Reboot',
    success: 'Successfully initiated rebooting of',
    failure: 'Failed to reboot instances',
  },
  hibernate: {
    title: ['Hibernate instance?', 'Hibernate instances?'],
    question:
      'Are you sure you want to hibernate these instances? The contents of the instance memory (RAM) are saved to the root EBS volume.',
    confirmLabel: 'Hibernate',
    success: 'Successfully initiated hibernation of',
    failure: 'Failed to hibernate instances',
  },
  terminate: {
    title: ['Terminate (delete) instance?', 'Terminate (delete) instances?'],
    question:
      'On an EBS-backed instance, the default action is for the root EBS volume to be deleted when the instance is terminated. Storage on any local drives will be lost.',
    confirmLabel: 'Terminate (delete)',
    success: 'Successfully terminated (deleted)',
    failure: 'Failed to terminate instances',
  },
};

const TERMINATE_CONFIRMATION = 'delete';

interface InstanceStateModalProps {
  action: InstanceStateAction;
  instances: readonly InstanceSummary[];
  onDismiss: () => void;
}

function InstanceList({ instances }: { instances: readonly InstanceSummary[] }) {
  return (
    <ul aria-label="Selected instances">
      {instances.map((instance) => (
        <li key={instance.instanceId}>{instanceLabel(instance)}</li>
      ))}
    </ul>
  );
}

/** The confirmation of an Instance state item; terminating asks for a typed word. */
export function InstanceStateModal({ action, instances, onDismiss }: InstanceStateModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const changeState = useChangeInstanceState();
  const copy = STATE_ACTION_COPY[action];
  const title = copy.title[instances.length === 1 ? 0 : 1];
  const instanceIds = instances.map((instance) => instance.instanceId);

  function confirm(): void {
    changeState.mutate(
      { action, instanceIds },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `${copy.success} ${instanceIds.join(', ')}` });
          onDismiss();
        },
        onError: (error) => {
          reportError(error, copy.failure);
          onDismiss();
        },
      },
    );
  }

  if (action === 'terminate') {
    return (
      <TypedConfirmationModal
        visible
        title={title}
        confirmationText={TERMINATE_CONFIRMATION}
        fieldLabel={`To confirm termination, type "${TERMINATE_CONFIRMATION}" in the field.`}
        confirmLabel={copy.confirmLabel}
        loading={changeState.isPending}
        onConfirm={confirm}
        onDismiss={onDismiss}
      >
        <SpaceBetween size="s">
          <Alert type="warning">{copy.question}</Alert>
          <InstanceList instances={instances} />
        </SpaceBetween>
      </TypedConfirmationModal>
    );
  }

  return (
    <Modal
      visible
      header={title}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={changeState.isPending} onClick={confirm}>
              {copy.confirmLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="s">
        <Box variant="p">{copy.question}</Box>
        <InstanceList instances={instances} />
      </SpaceBetween>
    </Modal>
  );
}
