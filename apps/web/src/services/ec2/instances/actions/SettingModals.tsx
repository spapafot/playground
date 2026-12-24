import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import { useState } from 'react';

import {
  describeFailure,
  useNotifications,
  type FailureMessage,
} from '../../../../shell/notifications';
import type { Ec2QueryArea } from '../../ec2-query-keys';
import { instancesApi } from '../instances-api';
import { useUpdateInstance } from '../instances-queries';
import type { InstanceDetail, InstanceSummary } from '../instances-types';
import { InstanceDetailGate, InstanceSettingModal } from './InstanceSettingModal';
import { useEditedValue } from '../../shared/use-edited-value';

interface ActionModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

interface FormProps {
  instance: InstanceDetail;
  onDismiss: () => void;
}

const SHUTDOWN_OPTIONS = [
  { value: 'stop', label: 'Stop' },
  { value: 'terminate', label: 'Terminate' },
] as const;
const NETWORK_AREAS: readonly Ec2QueryArea[] = ['instances', 'network-interfaces'];

/**
 * Saves one setting, then confirms with a flash and closes. A refused save keeps the dialog open:
 * show `error` inside it, as the dialog covers the flash messages.
 */
export function useSaveSetting<Value>(
  save: (value: Value) => Promise<void>,
  messages: { success: string; failure: string },
  onDone: () => void,
  areas?: readonly Ec2QueryArea[],
) {
  const { notify } = useNotifications();
  // Not from the mutation: the message can name a choice that the user has changed since
  const [error, setError] = useState<FailureMessage>();
  const mutation = useUpdateInstance(save, areas);
  return {
    isPending: mutation.isPending,
    error,
    submit: (value: Value) => {
      setError(undefined);
      mutation.mutate(value, {
        onSuccess: () => {
          notify({ type: 'success', content: messages.success });
          onDone();
        },
        onError: (cause) => setError(describeFailure(cause, messages.failure)),
      });
    },
  };
}

function TerminationProtectionForm({ instance, onDismiss }: FormProps) {
  const {
    value: enabled,
    setValue: setEnabled,
    isChanged,
  } = useEditedValue(instance.terminationProtection);
  const save = useSaveSetting(
    (value: boolean) => instancesApi.setTerminationProtection(instance.instanceId, value),
    {
      success: `Successfully updated termination protection for ${instance.instanceId}`,
      failure: 'Failed to update termination protection',
    },
    onDismiss,
  );
  return (
    <InstanceSettingModal
      header="Change termination protection"
      instanceId={instance.instanceId}
      submitDisabled={!isChanged}
      loading={save.isPending}
      error={save.error}
      onSubmit={() => save.submit(enabled)}
      onDismiss={onDismiss}
    >
      <FormField
        label="Termination protection"
        description="Prevents the instance from being terminated from the console, the CLI or the API."
      >
        <Checkbox checked={enabled} onChange={({ detail }) => setEnabled(detail.checked)}>
          Enable
        </Checkbox>
      </FormField>
    </InstanceSettingModal>
  );
}

export function TerminationProtectionModal({ instance, onDismiss }: ActionModalProps) {
  return (
    <InstanceDetailGate
      header="Change termination protection"
      instanceId={instance.instanceId}
      onDismiss={onDismiss}
    >
      {(detail) => <TerminationProtectionForm instance={detail} onDismiss={onDismiss} />}
    </InstanceDetailGate>
  );
}

function ShutdownBehaviorForm({ instance, onDismiss }: FormProps) {
  const {
    value: behavior,
    setValue: setBehavior,
    isChanged,
  } = useEditedValue<'stop' | 'terminate'>(
    instance.shutdownBehavior === 'terminate' ? 'terminate' : 'stop',
  );
  const save = useSaveSetting(
    (value: 'stop' | 'terminate') => instancesApi.setShutdownBehavior(instance.instanceId, value),
    {
      success: `Successfully updated shutdown behavior for ${instance.instanceId}`,
      failure: 'Failed to update shutdown behavior',
    },
    onDismiss,
  );
  return (
    <InstanceSettingModal
      header="Change shutdown behavior"
      instanceId={instance.instanceId}
      submitDisabled={!isChanged}
      loading={save.isPending}
      error={save.error}
      onSubmit={() => save.submit(behavior)}
      onDismiss={onDismiss}
    >
      <FormField
        label="Shutdown behavior"
        description="What happens when the instance is shut down from inside the operating system."
        controlId="shutdown-behavior"
      >
        <Select
          controlId="shutdown-behavior"
          selectedOption={SHUTDOWN_OPTIONS.find((option) => option.value === behavior) ?? null}
          options={[...SHUTDOWN_OPTIONS]}
          onChange={({ detail }) =>
            setBehavior(detail.selectedOption.value === 'terminate' ? 'terminate' : 'stop')
          }
        />
      </FormField>
    </InstanceSettingModal>
  );
}

export function ShutdownBehaviorModal({ instance, onDismiss }: ActionModalProps) {
  return (
    <InstanceDetailGate
      header="Change shutdown behavior"
      instanceId={instance.instanceId}
      onDismiss={onDismiss}
    >
      {(detail) => <ShutdownBehaviorForm instance={detail} onDismiss={onDismiss} />}
    </InstanceDetailGate>
  );
}

function SourceDestCheckForm({ instance, onDismiss }: FormProps) {
  // The checkbox stops the check, so it is checked while checking is off
  const {
    value: stopped,
    setValue: setStopped,
    isChanged,
  } = useEditedValue(instance.sourceDestCheck === false);
  const save = useSaveSetting(
    (checkEnabled: boolean) => instancesApi.setSourceDestCheck(instance.instanceId, checkEnabled),
    {
      success: `Successfully updated source/destination check for ${instance.instanceId}`,
      failure: 'Failed to update source/destination check',
    },
    onDismiss,
    NETWORK_AREAS,
  );
  return (
    <InstanceSettingModal
      header="Change source/destination check"
      instanceId={instance.instanceId}
      submitDisabled={!isChanged}
      loading={save.isPending}
      error={save.error}
      onSubmit={() => save.submit(!stopped)}
      onDismiss={onDismiss}
    >
      <FormField
        label="Source / destination checking"
        description="The check of the primary network interface. Turn it off for instances that route traffic, such as NAT instances."
      >
        <Checkbox checked={stopped} onChange={({ detail }) => setStopped(detail.checked)}>
          Stop
        </Checkbox>
      </FormField>
    </InstanceSettingModal>
  );
}

export function SourceDestCheckModal({ instance, onDismiss }: ActionModalProps) {
  return (
    <InstanceDetailGate
      header="Change source/destination check"
      instanceId={instance.instanceId}
      onDismiss={onDismiss}
    >
      {(detail) => <SourceDestCheckForm instance={detail} onDismiss={onDismiss} />}
    </InstanceDetailGate>
  );
}

export function DetailedMonitoringModal({ instance, onDismiss }: ActionModalProps) {
  const {
    value: enabled,
    setValue: setEnabled,
    isChanged,
  } = useEditedValue(instance.monitoring === 'enabled' || instance.monitoring === 'pending');
  const save = useSaveSetting(
    (value: boolean) => instancesApi.setDetailedMonitoring(instance.instanceId, value),
    {
      success: `Successfully ${enabled ? 'enabled' : 'disabled'} detailed monitoring for ${instance.instanceId}`,
      failure: 'Failed to change detailed monitoring',
    },
    onDismiss,
  );
  return (
    <InstanceSettingModal
      header="Manage detailed monitoring"
      instanceId={instance.instanceId}
      submitLabel="Confirm"
      submitDisabled={!isChanged}
      loading={save.isPending}
      error={save.error}
      onSubmit={() => save.submit(enabled)}
      onDismiss={onDismiss}
    >
      <FormField
        label="Detailed monitoring"
        description="Sends the instance metrics to CloudWatch every minute instead of every 5 minutes."
      >
        <Checkbox checked={enabled} onChange={({ detail }) => setEnabled(detail.checked)}>
          Enable
        </Checkbox>
      </FormField>
    </InstanceSettingModal>
  );
}
