import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { useInstanceTypes } from '../shared/instance-types-queries';
import { ActionModal } from './ActionModal';
import { DEFAULT_ENA_QUEUES, enaQueueOptions } from './ena-queues';
import { InterfaceChoiceField } from './InterfaceChoiceField';
import { useChangeNetworkInterface, useInstanceOptions } from './network-interfaces-queries';
import type { NetworkInterfaceSummary } from './network-interface-types';

const STOPPED_STATE = 'stopped';

interface EnaSettingModalProps {
  /** One attached interface, or all of an instance's: then the first field chooses one. */
  networkInterfaces: readonly NetworkInterfaceSummary[];
  onDismiss: () => void;
}

/** The instance an interface is attached to and what its type supports. */
function useAttachedInstance(networkInterface: NetworkInterfaceSummary | undefined) {
  const instances = useInstanceOptions();
  const instanceTypes = useInstanceTypes();
  const instance = instances.data?.find(
    (candidate) => candidate.instanceId === networkInterface?.attachment?.instanceId,
  );
  const type = instanceTypes.data?.instanceTypes.find(
    (candidate) => candidate.instanceType === instance?.instanceType,
  );
  return {
    instance,
    support: type?.launchSupport,
    error: instances.error ?? instanceTypes.error,
  };
}

function LoadError({ message }: { message: string }) {
  return (
    <Alert type="error" header="Failed to load the instance">
      {message}
    </Alert>
  );
}

/** "Manage ENA Express" of the network interface and the instance Actions menus. */
export function ManageEnaExpressModal({ networkInterfaces, onDismiss }: EnaSettingModalProps) {
  const { notify } = useNotifications();
  const [selectedId, setSelectedId] = useState(networkInterfaces[0]?.networkInterfaceId ?? '');
  const [edited, setEdited] = useState<{ enabled: boolean; udpEnabled: boolean } | null>(null);
  const networkInterface = networkInterfaces.find((item) => item.networkInterfaceId === selectedId);
  const { instance, support, error } = useAttachedInstance(networkInterface);
  const save = useChangeNetworkInterface(selectedId);
  if (!networkInterface) return null;
  const current = {
    enabled: networkInterface.attachment?.enaExpress ?? false,
    udpEnabled: networkInterface.attachment?.enaExpressUdp ?? false,
  };
  const { enabled, udpEnabled } = edited ?? current;
  const isChanged =
    enabled !== current.enabled ||
    (enabled && udpEnabled) !== (current.enabled && current.udpEnabled);

  function confirm(): void {
    save.mutate(
      { enaExpress: { enabled, udpEnabled: enabled && udpEnabled } },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully changed the ENA Express settings of ${selectedId}`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <ActionModal
      header="Manage ENA Express"
      confirmLabel="Save"
      loading={save.isPending}
      confirmDisabled={!support?.enaExpress || !isChanged}
      error={save.error}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <InterfaceChoiceField
          networkInterfaces={networkInterfaces}
          selected={networkInterface}
          onSelect={(id) => {
            setSelectedId(id);
            setEdited(null);
          }}
        />
        {error && <LoadError message={error.message} />}
        {support && !support.enaExpress && (
          <Alert type="info">
            The instance type {instance?.instanceType} does not support ENA Express.
          </Alert>
        )}
        <FormField label="ENA Express">
          <Checkbox
            checked={enabled}
            disabled={!support?.enaExpress}
            onChange={({ detail }) => setEdited({ enabled: detail.checked, udpEnabled })}
          >
            Enable
          </Checkbox>
        </FormField>
        <FormField label="ENA Express UDP">
          <Checkbox
            checked={enabled && udpEnabled}
            disabled={!support?.enaExpress || !enabled}
            onChange={({ detail }) => setEdited({ enabled, udpEnabled: detail.checked })}
          >
            Enable
          </Checkbox>
        </FormField>
      </SpaceBetween>
    </ActionModal>
  );
}

/** "Manage ENA queues": AWS takes a new number only while the instance is stopped. */
export function ManageEnaQueuesModal({ networkInterfaces, onDismiss }: EnaSettingModalProps) {
  const { notify } = useNotifications();
  const [selectedId, setSelectedId] = useState(networkInterfaces[0]?.networkInterfaceId ?? '');
  const [edited, setEdited] = useState<string | null>(null);
  const networkInterface = networkInterfaces.find((item) => item.networkInterfaceId === selectedId);
  const { instance, support, error } = useAttachedInstance(networkInterface);
  const save = useChangeNetworkInterface(selectedId);
  if (!networkInterface) return null;
  const current = networkInterface.attachment?.enaQueueCount;
  const currentChoice = current ? String(current) : DEFAULT_ENA_QUEUES;
  const chosen = edited ?? currentChoice;
  const options = enaQueueOptions(support?.enaQueues ?? null);
  const isStopped = instance?.state === STOPPED_STATE;
  const canChange = isStopped && Boolean(support?.enaQueues);

  function confirm(): void {
    save.mutate(
      { enaQueueCount: chosen === DEFAULT_ENA_QUEUES ? null : Number(chosen) },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully changed the number of ENA queues of ${selectedId}`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <ActionModal
      header="Manage ENA queues"
      confirmLabel="Save"
      loading={save.isPending}
      confirmDisabled={!canChange || chosen === currentChoice}
      error={save.error}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <InterfaceChoiceField
          networkInterfaces={networkInterfaces}
          selected={networkInterface}
          onSelect={(id) => {
            setSelectedId(id);
            setEdited(null);
          }}
        />
        {error && <LoadError message={error.message} />}
        {support && !support.enaQueues && (
          <Alert type="info">
            The number of ENA queues cannot be changed for the instance type{' '}
            {instance?.instanceType}.
          </Alert>
        )}
        {support?.enaQueues && !isStopped && (
          <Alert type="info">Stop the instance to change the number of ENA queues.</Alert>
        )}
        <FormField
          label="ENA queues"
          controlId="ena-queue-count"
          constraintText={
            support?.enaQueues
              ? `A power of 2, up to ${support.enaQueues.maximum} for the instance type.`
              : undefined
          }
        >
          <Select
            controlId="ena-queue-count"
            disabled={!canChange}
            options={options}
            selectedOption={
              options.find((option) => option.value === chosen) ?? { value: chosen, label: chosen }
            }
            onChange={({ detail }) => setEdited(detail.selectedOption.value ?? DEFAULT_ENA_QUEUES)}
          />
        </FormField>
      </SpaceBetween>
    </ActionModal>
  );
}
