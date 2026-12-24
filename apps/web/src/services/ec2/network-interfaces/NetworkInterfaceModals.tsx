import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { SecurityGroupMultiselect } from '../components/SecurityGroupMultiselect';
import { formatStateLabel } from '../ec2-format';
import { ActionModal } from './ActionModal';
import { idleTimeoutChange, idleTimeoutErrors, toIdleTimeoutDraft } from './idle-timeout-drafts';
import { IdleTimeoutFields } from './IdleTimeoutFields';
import {
  useAttachNetworkInterface,
  useChangeNetworkInterface,
  useDeleteNetworkInterfaces,
  useDetachNetworkInterface,
  useInstanceOptions,
} from './network-interfaces-queries';
import type { NetworkInterfaceChange, NetworkInterfaceSummary } from './network-interface-types';
import { useEditedValue } from '../shared/use-edited-value';

const MAX_DESCRIPTION_LENGTH = 255;

interface InterfaceModalProps {
  networkInterface: NetworkInterfaceSummary;
  onDismiss: () => void;
}

function useActionFeedback(onDismiss: () => void) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  return {
    onSuccess: (content: string) => notify({ type: 'success', content }),
    onError: (failureHeader: string) => (error: ApiError) => reportError(error, failureHeader),
    onSettled: onDismiss,
  };
}

function InterfaceIdField({ networkInterface }: { networkInterface: NetworkInterfaceSummary }) {
  return (
    <FormField label="Network interface ID">
      <Box>{networkInterface.networkInterfaceId}</Box>
    </FormField>
  );
}

/** "Attach network interface": an instance in the interface's Availability Zone. */
export function AttachNetworkInterfaceModal({ networkInterface, onDismiss }: InterfaceModalProps) {
  const feedback = useActionFeedback(onDismiss);
  const instances = useInstanceOptions();
  const attach = useAttachNetworkInterface(networkInterface.networkInterfaceId);
  const [instanceId, setInstanceId] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const options: SelectProps.Option[] = (instances.data ?? [])
    .filter((instance) => instance.availabilityZone === networkInterface.availabilityZone)
    .map((instance) => ({
      value: instance.instanceId,
      label: instance.instanceId,
      description: instance.name ?? undefined,
      tags: [formatStateLabel(instance.state), instance.instanceType ?? ''].filter(Boolean),
    }));

  function confirm(): void {
    setHasSubmitted(true);
    if (!instanceId) return;
    attach.mutate(instanceId, {
      onSuccess: () =>
        feedback.onSuccess(
          `Successfully attached network interface ${networkInterface.networkInterfaceId}`,
        ),
      onError: feedback.onError('Failed to attach network interface'),
      onSettled: feedback.onSettled,
    });
  }

  return (
    <ActionModal
      header="Attach network interface"
      confirmLabel="Attach"
      loading={attach.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <InterfaceIdField networkInterface={networkInterface} />
        <FormField
          label="Instance"
          controlId="attach-instance"
          description={`Instances in ${networkInterface.availabilityZone ?? 'the same Availability Zone'} that are not terminated.`}
          errorText={hasSubmitted && !instanceId ? 'Select an instance.' : undefined}
        >
          <Select
            controlId="attach-instance"
            placeholder="Select an instance"
            filteringType="auto"
            empty="No instances in this Availability Zone"
            statusType={instances.isPending ? 'loading' : 'finished'}
            loadingText="Loading instances"
            options={options}
            selectedOption={options.find((option) => option.value === instanceId) ?? null}
            onChange={({ detail }) => setInstanceId(detail.selectedOption.value ?? null)}
          />
        </FormField>
      </SpaceBetween>
    </ActionModal>
  );
}

export function DetachNetworkInterfaceModal({ networkInterface, onDismiss }: InterfaceModalProps) {
  const feedback = useActionFeedback(onDismiss);
  const detach = useDetachNetworkInterface(networkInterface.networkInterfaceId);
  const [force, setForce] = useState(false);

  function confirm(): void {
    const attachmentId = networkInterface.attachment?.attachmentId;
    if (!attachmentId) return;
    detach.mutate(
      { attachmentId, force },
      {
        onSuccess: () =>
          feedback.onSuccess(
            `Successfully detached network interface ${networkInterface.networkInterfaceId}`,
          ),
        onError: feedback.onError('Failed to detach network interface'),
        onSettled: feedback.onSettled,
      },
    );
  }

  return (
    <ActionModal
      header="Detach network interface"
      confirmLabel="Detach"
      loading={detach.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <Box variant="p">
          Are you sure that you want to detach the following network interface?{' '}
          <b>{networkInterface.networkInterfaceId}</b>
        </Box>
        <FormField label="Force detachment">
          <Checkbox checked={force} onChange={({ detail }) => setForce(detail.checked)}>
            Enable
          </Checkbox>
        </FormField>
      </SpaceBetween>
    </ActionModal>
  );
}

interface ChangeModalProps extends InterfaceModalProps {
  header: string;
  /** "Save" unless the console names the button otherwise. */
  confirmLabel?: string;
  successText: string;
  change: NetworkInterfaceChange | null;
  children: ReactNode;
}

/** The "Change ..." and "Modify ..." dialogs: one attribute of one network interface. */
export function ChangeAttributeModal({
  networkInterface,
  onDismiss,
  header,
  confirmLabel = 'Save',
  successText,
  change,
  children,
}: ChangeModalProps) {
  const { notify } = useNotifications();
  const save = useChangeNetworkInterface(networkInterface.networkInterfaceId);

  function confirm(): void {
    if (!change) return;
    save.mutate(change, {
      onSuccess: () => {
        notify({ type: 'success', content: successText });
        onDismiss();
      },
    });
  }

  return (
    <ActionModal
      header={header}
      confirmLabel={confirmLabel}
      loading={save.isPending}
      confirmDisabled={!change}
      error={save.error}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <InterfaceIdField networkInterface={networkInterface} />
        {children}
      </SpaceBetween>
    </ActionModal>
  );
}

export function ChangeSecurityGroupsModal({ networkInterface, onDismiss }: InterfaceModalProps) {
  const [loadedGroupIds] = useState(() => networkInterface.groups.map((group) => group.groupId));
  const [groupIds, setGroupIds] = useState(loadedGroupIds);
  const id = networkInterface.networkInterfaceId;
  return (
    <ChangeAttributeModal
      networkInterface={networkInterface}
      onDismiss={onDismiss}
      header="Change security groups"
      successText={`Successfully changed security groups of ${id}`}
      change={groupIds.length > 0 ? { groupIds, loadedGroupIds } : null}
    >
      <FormField
        label="Associated security groups"
        controlId="change-security-groups"
        errorText={groupIds.length === 0 ? 'Select at least one security group.' : undefined}
      >
        <SecurityGroupMultiselect
          controlId="change-security-groups"
          vpcId={networkInterface.vpcId ?? undefined}
          includeAssociated
          selectedGroupIds={groupIds}
          onChange={setGroupIds}
        />
      </FormField>
    </ChangeAttributeModal>
  );
}

export function ChangeSourceDestCheckModal({ networkInterface, onDismiss }: InterfaceModalProps) {
  const {
    value: enabled,
    setValue: setEnabled,
    isChanged,
  } = useEditedValue(networkInterface.sourceDestCheck);
  const id = networkInterface.networkInterfaceId;
  return (
    <ChangeAttributeModal
      networkInterface={networkInterface}
      onDismiss={onDismiss}
      header="Change source/dest. check"
      successText={`Successfully changed source/dest. check of ${id}`}
      change={isChanged ? { sourceDestCheck: enabled } : null}
    >
      <FormField label="Source/destination checking">
        <Checkbox checked={enabled} onChange={({ detail }) => setEnabled(detail.checked)}>
          Enable
        </Checkbox>
      </FormField>
    </ChangeAttributeModal>
  );
}

export function ChangeTerminationBehaviorModal({
  networkInterface,
  onDismiss,
}: InterfaceModalProps) {
  const {
    value: enabled,
    setValue: setEnabled,
    isChanged,
  } = useEditedValue(networkInterface.attachment?.deleteOnTermination ?? false);
  const id = networkInterface.networkInterfaceId;
  return (
    <ChangeAttributeModal
      networkInterface={networkInterface}
      onDismiss={onDismiss}
      header="Change termination behavior"
      successText={`Successfully changed termination behavior of ${id}`}
      change={isChanged ? { deleteOnTermination: enabled } : null}
    >
      <FormField label="Delete on termination">
        <Checkbox checked={enabled} onChange={({ detail }) => setEnabled(detail.checked)}>
          Enable
        </Checkbox>
      </FormField>
    </ChangeAttributeModal>
  );
}

export function ChangeDescriptionModal({ networkInterface, onDismiss }: InterfaceModalProps) {
  const {
    value: description,
    setValue: setDescription,
    isChanged,
  } = useEditedValue(networkInterface.description);
  const id = networkInterface.networkInterfaceId;
  const tooLong = description.length > MAX_DESCRIPTION_LENGTH;
  return (
    <ChangeAttributeModal
      networkInterface={networkInterface}
      onDismiss={onDismiss}
      header="Change description"
      successText={`Successfully changed description of ${id}`}
      change={tooLong || !isChanged ? null : { description }}
    >
      <FormField
        label="Description"
        controlId="change-description"
        errorText={tooLong ? 'Descriptions can have up to 255 characters.' : undefined}
      >
        <Input
          controlId="change-description"
          value={description}
          onChange={({ detail }) => setDescription(detail.value)}
        />
      </FormField>
    </ChangeAttributeModal>
  );
}

export function ModifyIdleTimeoutModal({ networkInterface, onDismiss }: InterfaceModalProps) {
  const [draft, setDraft] = useState(() => toIdleTimeoutDraft(networkInterface.idleTimeouts));
  const errors = idleTimeoutErrors(draft);
  const changed = idleTimeoutChange(draft, networkInterface.idleTimeouts);
  const hasErrors = Object.keys(errors).length > 0;
  return (
    <ChangeAttributeModal
      networkInterface={networkInterface}
      onDismiss={onDismiss}
      header="Modify idle connection tracking timeout"
      successText={`Successfully modified the idle connection tracking timeout of ${networkInterface.networkInterfaceId}`}
      change={changed && !hasErrors ? { idleTimeouts: changed } : null}
    >
      <IdleTimeoutFields draft={draft} errors={errors} onChange={setDraft} />
    </ChangeAttributeModal>
  );
}

interface DeleteNetworkInterfacesModalProps {
  networkInterfaces: readonly NetworkInterfaceSummary[];
  onDismiss: () => void;
  onDeleted: (networkInterfaceIds: string[]) => void;
}

export function DeleteNetworkInterfacesModal({
  networkInterfaces,
  onDismiss,
  onDeleted,
}: DeleteNetworkInterfacesModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteInterfaces = useDeleteNetworkInterfaces();

  function confirm(): void {
    deleteInterfaces.mutate(
      networkInterfaces.map((networkInterface) => networkInterface.networkInterfaceId),
      {
        onSuccess: ({ succeeded, failures }) => {
          if (succeeded.length > 0) {
            notify({
              type: 'success',
              content:
                succeeded.length === 1
                  ? `Successfully deleted network interface ${succeeded[0]}`
                  : `Successfully deleted ${succeeded.length} network interfaces`,
            });
            onDeleted(succeeded);
          }
          for (const { item, error } of failures) {
            reportError(error, `Failed to delete network interface ${item}`);
          }
        },
        onError: (error) => reportError(error, 'Failed to delete network interfaces'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <ActionModal
      header="Delete network interface"
      confirmLabel="Delete"
      loading={deleteInterfaces.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="s">
        <Box variant="p">
          Are you sure that you want to delete the following network interfaces?
        </Box>
        <ul>
          {networkInterfaces.map((networkInterface) => (
            <li key={networkInterface.networkInterfaceId}>
              <b>{networkInterface.networkInterfaceId}</b>
            </li>
          ))}
        </ul>
      </SpaceBetween>
    </ActionModal>
  );
}
