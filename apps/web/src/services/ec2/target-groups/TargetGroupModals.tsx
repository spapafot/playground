import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import { useState, type ReactNode } from 'react';

import { LoadingState } from '../../../components/LoadingState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { plural } from '../ec2-format';
import { FormModal } from '../components/FormModal';
import { ElbTagsModal } from '../load-balancers/ElbTags';
import { InstancePickerModal } from '../load-balancers/InstancePicker';
import { validatePort } from '../load-balancers/listener-protocols';
import type { KeyValueAttribute } from '../load-balancers/load-balancer-types';
import {
  useDeleteLoadBalancingResource,
  useLoadBalancingMutation,
} from '../load-balancers/load-balancers-queries';
import { EditAttributesModal } from '../load-balancers/LoadBalancerModals';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import {
  HealthCheckFields,
  toHealthCheckChanges,
  toHealthCheckDraft,
  validateHealthCheck,
} from './HealthCheckFields';
import {
  isSingleTargetType,
  SingleTargetField,
  type SingleTargetType,
  toSingleTarget,
  validateSingleTarget,
} from './SingleTargetField';
import { targetGroupAttributes } from './target-group-format';
import type { TargetGroupSummary, TargetInput } from './target-group-types';
import { targetGroupsApi } from './target-groups-api';
import {
  targetGroupQueryKeys,
  useTargetGroupAttributes,
  useTargetGroupTags,
} from './target-groups-queries';

const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const MAX_OCTET = 255;

interface TargetGroupModalProps {
  targetGroup: TargetGroupSummary;
  onDismiss: () => void;
}

export function validateIpAddress(text: string): string | undefined {
  const match = IPV4_PATTERN.exec(text.trim());
  const valid = match?.slice(1).every((octet) => Number(octet) <= MAX_OCTET) ?? false;
  return valid ? undefined : 'Enter an IPv4 address such as 172.31.0.10.';
}

export function DeleteTargetGroupModal({
  targetGroup,
  onDismiss,
  onDeleted,
}: TargetGroupModalProps & { onDeleted?: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const remove = useDeleteLoadBalancingResource(
    () => targetGroupsApi.deleteTargetGroup(targetGroup.name),
    targetGroupQueryKeys.detail(targetGroup.name),
  );
  return (
    <FormModal
      header="Delete target group"
      saveLabel="Delete"
      saving={remove.isPending}
      onDismiss={onDismiss}
      onSave={() =>
        remove.mutate(undefined, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully deleted target group ${targetGroup.name}`,
            });
            onDismiss();
            onDeleted?.();
          },
          onError: (error) => reportError(error, 'Failed to delete target group'),
        })
      }
    >
      Are you sure you want to delete the target group <b>{targetGroup.name}</b>?
    </FormModal>
  );
}

export function EditHealthCheckModal({ targetGroup, onDismiss }: TargetGroupModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  // Kept as loaded: an edit sends only what the user changed since then
  const [loaded] = useState(() => toHealthCheckDraft(targetGroup.healthCheck, targetGroup));
  const [draft, setDraft] = useState(loaded);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateHealthCheck(draft, targetGroup);
  const save = useLoadBalancingMutation(() =>
    targetGroupsApi.changeHealthCheck(targetGroup.name, toHealthCheckChanges(draft, loaded)),
  );
  return (
    <FormModal
      header="Edit health check settings"
      saving={save.isPending}
      onDismiss={onDismiss}
      onSave={() => {
        setHasSubmitted(true);
        if (Object.keys(errors).length > 0) return;
        save.mutate(undefined, {
          onSuccess: () => {
            notify({ type: 'success', content: 'Successfully updated the health check settings.' });
            onDismiss();
          },
          onError: (error) => reportError(error, 'Failed to update the health check settings'),
        });
      }}
    >
      <HealthCheckFields
        target={targetGroup}
        value={draft}
        onChange={setDraft}
        errors={hasSubmitted ? errors : {}}
      />
    </FormModal>
  );
}

export function EditTargetGroupAttributesModal({ targetGroup, onDismiss }: TargetGroupModalProps) {
  const attributes = useTargetGroupAttributes(targetGroup.name);
  const save = useLoadBalancingMutation((changed: KeyValueAttribute[]) =>
    targetGroupsApi.setAttributes(targetGroup.name, changed),
  );
  return (
    <EditAttributesModal
      header="Edit target group attributes"
      definitions={targetGroupAttributes(targetGroup)}
      attributes={attributes}
      onSave={save.mutateAsync}
      onDismiss={onDismiss}
    />
  );
}

export function TargetGroupTagsModal({ targetGroup, onDismiss }: TargetGroupModalProps) {
  const tags = useTargetGroupTags(targetGroup.name);
  const save = useLoadBalancingMutation((next: Ec2Tag[]) =>
    targetGroupsApi.setTags(targetGroup.name, next),
  );
  if (!tags.data) {
    return (
      <FormModal header="Manage tags" saving onSave={() => {}} onDismiss={onDismiss}>
        <LoadingState text="Loading tags" />
      </FormModal>
    );
  }
  return <ElbTagsModal tags={tags.data} onSave={save.mutateAsync} onDismiss={onDismiss} />;
}

/** Registers the one target of a Lambda or Application Load Balancer target group. */
function RegisterSingleTargetModal({
  targetGroup,
  targetType,
  onDismiss,
}: TargetGroupModalProps & { targetType: SingleTargetType }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [targetId, setTargetId] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errorText = validateSingleTarget(targetType, targetId);
  const register = useLoadBalancingMutation(() =>
    targetGroupsApi.registerTargets(targetGroup.name, [
      toSingleTarget(targetType, targetId, targetGroup.port),
    ]),
  );
  return (
    <FormModal
      header="Register target"
      saveLabel="Register target"
      saving={register.isPending}
      onDismiss={onDismiss}
      onSave={() => {
        setHasSubmitted(true);
        if (errorText) return;
        register.mutate(undefined, {
          onSuccess: () => {
            notify({ type: 'success', content: 'Successfully registered the target.' });
            onDismiss();
          },
          onError: (error) => reportError(error, 'Failed to register the target'),
        });
      }}
    >
      <SingleTargetField
        targetType={targetType}
        vpcId={targetGroup.vpcId}
        port={targetGroup.port}
        value={targetId}
        onChange={setTargetId}
        errorText={hasSubmitted ? errorText : undefined}
      />
    </FormModal>
  );
}

interface RegisterTargetsModalProps extends TargetGroupModalProps {
  registeredIds: readonly string[];
}

export function RegisterTargetsModal(props: RegisterTargetsModalProps) {
  const { targetType } = props.targetGroup;
  return isSingleTargetType(targetType) ? (
    <RegisterSingleTargetModal {...props} targetType={targetType} />
  ) : (
    <RegisterPendingTargetsModal {...props} />
  );
}

/** Register targets of an instance or IP target group. */
function RegisterPendingTargetsModal({
  targetGroup,
  registeredIds,
  onDismiss,
}: RegisterTargetsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [port, setPort] = useState(String(targetGroup.port ?? ''));
  const [ipAddress, setIpAddress] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const register = useLoadBalancingMutation((targets: TargetInput[]) =>
    targetGroupsApi.registerTargets(targetGroup.name, targets),
  );
  const portError = validatePort(port);

  function registerTargets(ids: string[]): void {
    setHasSubmitted(true);
    if (portError) return;
    register.mutate(
      ids.map((id) => ({ id, port: Number(port) })),
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully registered ${plural(ids.length, 'target')}.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to register targets'),
      },
    );
  }

  const portField = (
    <FormField
      label={targetGroup.targetType === 'instance' ? 'Ports for the selected instances' : 'Ports'}
      controlId="register-targets-port"
      description="Ports for routing traffic to the selected targets."
      constraintText="1-65535"
      errorText={hasSubmitted ? portError : undefined}
    >
      <Input
        controlId="register-targets-port"
        type="number"
        inputMode="numeric"
        value={port}
        onChange={({ detail }) => setPort(detail.value)}
      />
    </FormField>
  );

  if (targetGroup.targetType === 'instance') {
    return (
      <InstancePickerModal
        title="Register targets"
        vpcId={targetGroup.vpcId}
        excludeIds={registeredIds}
        confirmLabel="Register pending targets"
        loading={register.isPending}
        onDismiss={onDismiss}
        onConfirm={registerTargets}
      >
        {portField}
      </InstancePickerModal>
    );
  }

  const ipError = validateIpAddress(ipAddress);
  return (
    <FormModal
      header="Register targets"
      saveLabel="Register pending targets"
      saving={register.isPending}
      onDismiss={onDismiss}
      onSave={() => {
        setHasSubmitted(true);
        if (!ipError) registerTargets([ipAddress.trim()]);
      }}
    >
      <SpaceBetween size="l">
        <FormField
          label="IP address"
          controlId="register-targets-ip"
          description="Enter an IPv4 address from the VPC of the target group."
          errorText={hasSubmitted ? ipError : undefined}
        >
          <Input
            controlId="register-targets-ip"
            value={ipAddress}
            onChange={({ detail }) => setIpAddress(detail.value)}
          />
        </FormField>
        {portField}
      </SpaceBetween>
    </FormModal>
  );
}

type ActionId = 'delete' | 'edit-health-check' | 'edit-attributes' | 'manage-tags';

/** The Actions menu of the list and the detail page for exactly one target group. */
export function useTargetGroupActions(
  targetGroup: TargetGroupSummary | undefined,
  options: { ariaLabel?: string; onDeleted?: () => void } = {},
): { actionsMenu: ReactNode; modal: ReactNode } {
  // The modal keeps its own target group: a delete takes the row, and so the selection, away
  const [open, setOpen] = useState<{ action: ActionId; target: TargetGroupSummary } | null>(null);
  const close = () => setOpen(null);
  const items: ButtonDropdownProps.Item[] = [
    { id: 'delete', text: 'Delete', disabled: !targetGroup },
    {
      id: 'edit-health-check',
      text: 'Edit health check settings',
      disabled: !targetGroup,
    },
    { id: 'edit-attributes', text: 'Edit target group attributes', disabled: !targetGroup },
    { id: 'manage-tags', text: 'Manage tags', disabled: !targetGroup },
  ];

  const actionsMenu = (
    <ButtonDropdown
      ariaLabel={options.ariaLabel ?? 'Actions for target groups'}
      disabled={!targetGroup}
      items={items}
      onItemClick={({ detail }) =>
        targetGroup && setOpen({ action: detail.id as ActionId, target: targetGroup })
      }
    >
      Actions
    </ButtonDropdown>
  );

  let modal: ReactNode = null;
  if (open?.action === 'delete') {
    modal = (
      <DeleteTargetGroupModal
        targetGroup={open.target}
        onDismiss={close}
        onDeleted={options.onDeleted}
      />
    );
  } else if (open?.action === 'edit-health-check') {
    modal = <EditHealthCheckModal targetGroup={open.target} onDismiss={close} />;
  } else if (open?.action === 'edit-attributes') {
    modal = <EditTargetGroupAttributesModal targetGroup={open.target} onDismiss={close} />;
  } else if (open?.action === 'manage-tags') {
    modal = <TargetGroupTagsModal targetGroup={open.target} onDismiss={close} />;
  }
  return { actionsMenu, modal };
}
