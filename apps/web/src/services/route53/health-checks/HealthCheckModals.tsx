import Box from '@cloudscape-design/components/box';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { HealthCheckSwitches } from '../health-checks-api';
import { useDeleteHealthCheck, useSetHealthCheckSwitches } from '../health-checks-queries';
import type { HealthCheck } from '../route53-types';
import { healthCheckName } from './health-check-format';

export type HealthCheckAction = 'invert' | 'disable' | 'delete';

interface HealthCheckModalProps {
  /** As it was when the dialog opened. */
  healthCheck: HealthCheck;
  onDismiss: () => void;
}

function DeleteHealthCheckModal({
  healthCheck,
  onDismiss,
  onDeleted,
}: HealthCheckModalProps & { onDeleted?: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deletion = useDeleteHealthCheck();
  const name = healthCheckName(healthCheck);

  function remove(): void {
    deletion.mutate(healthCheck.id, {
      onSuccess: () => {
        notify({ type: 'success', content: `Health check ${name} was deleted.` });
        onDeleted?.();
      },
      onError: (error) => reportError(error, 'Failed to delete health check'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete health check"
      confirmationText="confirm"
      fieldLabel="To delete this health check, enter confirm in the box below."
      confirmLabel="Delete"
      loading={deletion.isPending}
      onConfirm={remove}
      onDismiss={onDismiss}
    >
      Permanently delete health check <b>{name}</b>? You can&apos;t undo this action.
    </TypedConfirmationModal>
  );
}

interface SwitchTexts {
  header: string;
  saveLabel: string;
  body: string;
  done: string;
  switches: HealthCheckSwitches;
}

/** The two ways back, enabling and no longer inverting, are built without a capture. */
function switchTexts(action: 'invert' | 'disable', healthCheck: HealthCheck): SwitchTexts {
  const name = healthCheckName(healthCheck);
  if (action === 'invert') {
    return healthCheck.isInverted
      ? {
          header: `Stop inverting the health check status for ${name}?`,
          saveLabel: 'Stop inverting',
          body: 'This health check will report as healthy when the endpoint is healthy, and unhealthy when the endpoint is unhealthy.',
          done: `The status of health check ${name} is no longer inverted.`,
          switches: { isInverted: false },
        }
      : {
          header: `Invert health check status for ${name}?`,
          saveLabel: 'Invert',
          body: 'When inverted, this health check will report as healthy when the endpoint is unhealthy, and unhealthy when the endpoint is healthy.',
          done: `The status of health check ${name} is inverted.`,
          switches: { isInverted: true },
        };
  }
  return healthCheck.isDisabled
    ? {
        header: `Enable health check ${name}?`,
        saveLabel: 'Enable',
        body: 'After you enable the health check the health status of the target is tracked again.',
        done: `Health check ${name} was enabled.`,
        switches: { isDisabled: false },
      }
    : {
        header: `Disable health check ${name}?`,
        saveLabel: 'Disable',
        body: 'After you disable the health check the health status of the target is no longer tracked. Route 53 then considers it healthy, or unhealthy if it is inverted.',
        done: `Health check ${name} was disabled.`,
        switches: { isDisabled: true },
      };
}

function SwitchHealthCheckModal({
  healthCheck,
  action,
  onDismiss,
}: HealthCheckModalProps & { action: 'invert' | 'disable' }) {
  const { notify } = useNotifications();
  const setSwitches = useSetHealthCheckSwitches(healthCheck.id);
  const texts = switchTexts(action, healthCheck);

  function save(): void {
    setSwitches.mutate(texts.switches, {
      onSuccess: () => {
        notify({ type: 'success', content: texts.done });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header={texts.header}
      saveLabel={texts.saveLabel}
      saving={setSwitches.isPending}
      error={dialogFailure(setSwitches.error, 'Failed to update health check')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <Box>{texts.body}</Box>
    </FormModal>
  );
}

/** The dialog of an action. Mount it only while it is open. */
export function HealthCheckActionModal({
  action,
  ...props
}: HealthCheckModalProps & { action: HealthCheckAction; onDeleted?: () => void }) {
  if (action === 'delete') return <DeleteHealthCheckModal {...props} />;
  return (
    <SwitchHealthCheckModal
      healthCheck={props.healthCheck}
      action={action}
      onDismiss={props.onDismiss}
    />
  );
}
