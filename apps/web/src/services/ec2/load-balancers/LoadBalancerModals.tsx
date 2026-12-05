import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import type { UseQueryResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import type { ApiError } from '../../../api/client';

import { LoadingState } from '../../../components/LoadingState';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { SecurityGroupMultiselect } from '../components/SecurityGroupMultiselect';
import { ElbTagsModal } from './ElbTags';
import { LOAD_BALANCER_ATTRIBUTES, type AttributeDefinition } from './load-balancer-format';
import type {
  ClassicAttributes,
  Elbv2LoadBalancerType,
  KeyValueAttribute,
  LoadBalancerSummary,
} from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import {
  loadBalancerQueryKeys,
  useClassicAttributes,
  useDeleteLoadBalancingResource,
  useLoadBalancerAttributes,
  useLoadBalancerTags,
  useLoadBalancingMutation,
} from './load-balancers-queries';

const MIN_DRAINING_TIMEOUT = 1;
const MAX_DRAINING_TIMEOUT = 3600;
const MAX_IDLE_TIMEOUT = 4000;

interface LoadBalancerModalProps {
  loadBalancer: LoadBalancerSummary;
  onDismiss: () => void;
}

interface FormModalProps {
  header: string;
  saving: boolean;
  onSave: () => void;
  onDismiss: () => void;
  children: ReactNode;
  saveLabel?: string;
}

/** A modal with the console's "Cancel" and primary "Save" footer. */
export function FormModal({
  header,
  saving,
  onSave,
  onDismiss,
  children,
  saveLabel = 'Save changes',
}: FormModalProps) {
  return (
    <Modal
      visible
      header={header}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} onClick={onSave}>
              {saveLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {children}
    </Modal>
  );
}

export function DeleteLoadBalancerModal({
  loadBalancer,
  onDismiss,
  onDeleted,
}: LoadBalancerModalProps & { onDeleted?: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const isClassic = loadBalancer.type === 'classic';
  const remove = useDeleteLoadBalancingResource(
    () =>
      isClassic
        ? loadBalancersApi.deleteClassicLoadBalancer(loadBalancer.name)
        : loadBalancersApi.deleteLoadBalancer(loadBalancer.name),
    isClassic
      ? loadBalancerQueryKeys.classic(loadBalancer.name)
      : loadBalancerQueryKeys.detail(loadBalancer.name),
  );

  return (
    <TypedConfirmationModal
      visible
      title="Delete load balancer"
      confirmationText="confirm"
      fieldLabel='To confirm deletion, type "confirm" in the field.'
      confirmLabel="Delete"
      loading={remove.isPending}
      onDismiss={onDismiss}
      onConfirm={() =>
        remove.mutate(undefined, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully deleted load balancer ${loadBalancer.name}`,
            });
            onDismiss();
            onDeleted?.();
          },
          onError: (error) => reportError(error, 'Failed to delete load balancer'),
        })
      }
    >
      Are you sure you want to delete the load balancer <b>{loadBalancer.name}</b>? Deleting it also
      deletes its listeners. You can&apos;t undo this action.
    </TypedConfirmationModal>
  );
}

export function EditSecurityGroupsModal({ loadBalancer, onDismiss }: LoadBalancerModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [groupIds, setGroupIds] = useState<string[]>(loadBalancer.securityGroups);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const save = useLoadBalancingMutation((ids: string[]) =>
    loadBalancer.type === 'classic'
      ? loadBalancersApi.setClassicSecurityGroups(loadBalancer.name, ids)
      : loadBalancersApi.setSecurityGroups(loadBalancer.name, ids),
  );
  const error = groupIds.length === 0 ? 'Select at least one security group.' : undefined;

  return (
    <FormModal
      header="Edit security groups"
      saving={save.isPending}
      onDismiss={onDismiss}
      onSave={() => {
        setHasSubmitted(true);
        if (error) return;
        save.mutate(groupIds, {
          onSuccess: () => {
            notify({ type: 'success', content: 'Successfully updated security groups.' });
            onDismiss();
          },
          onError: (failure) => reportError(failure, 'Failed to update security groups'),
        });
      }}
    >
      <FormField
        label="Security groups"
        controlId="edit-load-balancer-security-groups"
        description="A security group is a set of firewall rules that control the traffic to your load balancer."
        errorText={hasSubmitted ? error : undefined}
      >
        <SecurityGroupMultiselect
          controlId="edit-load-balancer-security-groups"
          vpcId={loadBalancer.vpcId ?? undefined}
          selectedGroupIds={groupIds}
          onChange={setGroupIds}
        />
      </FormField>
    </FormModal>
  );
}

function AttributeField({
  definition,
  value,
  error,
  onChange,
}: {
  definition: AttributeDefinition;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const controlId = `attribute-${definition.key}`;
  if (definition.kind === 'switch') {
    return (
      <FormField label={definition.label}>
        <Toggle
          checked={value === 'true'}
          onChange={({ detail }) => onChange(String(detail.checked))}
        >
          {value === 'true' ? 'On' : 'Off'}
        </Toggle>
      </FormField>
    );
  }
  if (definition.kind === 'choice') {
    const options = definition.options ?? [];
    return (
      <FormField label={definition.label} controlId={controlId}>
        <Select
          controlId={controlId}
          options={options}
          selectedOption={options.find((option) => option.value === value) ?? null}
          onChange={({ detail }) => onChange(detail.selectedOption.value ?? value)}
        />
      </FormField>
    );
  }
  return (
    <FormField
      label={definition.label}
      controlId={controlId}
      constraintText={`${definition.min ?? 0}-${definition.max ?? ''} seconds`}
      errorText={error}
    >
      <Input
        controlId={controlId}
        type="number"
        inputMode="numeric"
        value={value}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

function validateAttribute(definition: AttributeDefinition, value: string): string | undefined {
  if (definition.kind !== 'seconds') return undefined;
  const seconds = Number(value);
  const inRange =
    value.trim() !== '' &&
    Number.isInteger(seconds) &&
    seconds >= (definition.min ?? 0) &&
    seconds <= (definition.max ?? 0);
  return inRange
    ? undefined
    : `Enter a whole number from ${definition.min ?? 0} to ${definition.max ?? 0}.`;
}

interface AttributesFormProps {
  header: string;
  /** The resource's attributes, shown as edited fields. */
  definitions: readonly AttributeDefinition[];
  attributes: readonly KeyValueAttribute[];
  /** Saves the changed attributes only. */
  onSave: (changed: KeyValueAttribute[]) => Promise<unknown>;
  onDismiss: () => void;
}

function AttributesForm({
  header,
  definitions,
  attributes,
  onSave,
  onDismiss,
}: AttributesFormProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      definitions.map((definition) => [
        definition.key,
        attributes.find((attribute) => attribute.key === definition.key)?.value ?? '',
      ]),
    ),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const errors = Object.fromEntries(
    definitions.map((definition) => [
      definition.key,
      validateAttribute(definition, values[definition.key] ?? ''),
    ]),
  );

  async function submit(): Promise<void> {
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    const changed = definitions
      .map((definition) => ({ key: definition.key, value: values[definition.key] ?? '' }))
      .filter(
        (attribute) =>
          attributes.find((existing) => existing.key === attribute.key)?.value !== attribute.value,
      );
    if (changed.length === 0) {
      onDismiss();
      return;
    }
    setSaving(true);
    try {
      await onSave(changed);
      notify({ type: 'success', content: 'Successfully updated the attributes.' });
      onDismiss();
    } catch (error) {
      reportError(error as ApiError, 'Failed to update the attributes');
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormModal header={header} saving={saving} onDismiss={onDismiss} onSave={() => void submit()}>
      <SpaceBetween size="l">
        {definitions.map((definition) => (
          <AttributeField
            key={definition.key}
            definition={definition}
            value={values[definition.key] ?? ''}
            error={hasSubmitted ? errors[definition.key] : undefined}
            onChange={(value) => setValues({ ...values, [definition.key]: value })}
          />
        ))}
      </SpaceBetween>
    </FormModal>
  );
}

/** Edits the given attributes once they load; used by load balancers and target groups. */
export function EditAttributesModal({
  header,
  definitions,
  attributes,
  onSave,
  onDismiss,
}: Omit<AttributesFormProps, 'attributes'> & {
  attributes: UseQueryResult<KeyValueAttribute[], ApiError>;
}) {
  if (!attributes.data) {
    return (
      <FormModal header={header} saving onSave={() => {}} onDismiss={onDismiss}>
        <LoadingState text="Loading attributes" />
      </FormModal>
    );
  }
  return (
    <AttributesForm
      header={header}
      definitions={definitions}
      attributes={attributes.data}
      onSave={onSave}
      onDismiss={onDismiss}
    />
  );
}

export function EditLoadBalancerAttributesModal({
  loadBalancer,
  onDismiss,
}: LoadBalancerModalProps) {
  const attributes = useLoadBalancerAttributes(loadBalancer.name);
  const save = useLoadBalancingMutation((changed: KeyValueAttribute[]) =>
    loadBalancersApi.setAttributes(loadBalancer.name, changed),
  );
  return (
    <EditAttributesModal
      header="Edit load balancer attributes"
      definitions={LOAD_BALANCER_ATTRIBUTES[loadBalancer.type as Elbv2LoadBalancerType]}
      attributes={attributes}
      onSave={save.mutateAsync}
      onDismiss={onDismiss}
    />
  );
}

function ClassicAttributesForm({
  loadBalancer,
  attributes,
  onDismiss,
}: LoadBalancerModalProps & { attributes: ClassicAttributes }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [crossZone, setCrossZone] = useState(attributes.crossZoneLoadBalancing);
  const [draining, setDraining] = useState(attributes.connectionDraining.enabled);
  const [drainingTimeout, setDrainingTimeout] = useState(
    String(attributes.connectionDraining.timeout),
  );
  const [idleTimeout, setIdleTimeout] = useState(String(attributes.idleTimeout));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const save = useLoadBalancingMutation((input: ClassicAttributes) =>
    loadBalancersApi.setClassicAttributes(loadBalancer.name, input),
  );
  const drainingError = inRange(drainingTimeout, MIN_DRAINING_TIMEOUT, MAX_DRAINING_TIMEOUT)
    ? undefined
    : 'Valid values: 1-3600 (integers only)';
  const idleError = inRange(idleTimeout, 1, MAX_IDLE_TIMEOUT)
    ? undefined
    : 'Enter a whole number from 1 to 4000.';

  function submit(): void {
    setHasSubmitted(true);
    if (drainingError || idleError) return;
    save.mutate(
      {
        crossZoneLoadBalancing: crossZone,
        connectionDraining: { enabled: draining, timeout: Number(drainingTimeout) },
        idleTimeout: Number(idleTimeout),
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Successfully updated load balancer attributes.' });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to update load balancer attributes'),
      },
    );
  }

  return (
    <FormModal
      header="Edit load balancer attributes"
      saving={save.isPending}
      onDismiss={onDismiss}
      onSave={submit}
    >
      <SpaceBetween size="l">
        <Checkbox checked={crossZone} onChange={({ detail }) => setCrossZone(detail.checked)}>
          Enable cross-zone load balancing
        </Checkbox>
        <Checkbox checked={draining} onChange={({ detail }) => setDraining(detail.checked)}>
          Enable connection draining
        </Checkbox>
        <FormField
          label="Timeout (draining interval)"
          controlId="classic-draining-timeout"
          constraintText="Valid values: 1-3600 (integers only)"
          errorText={hasSubmitted ? drainingError : undefined}
        >
          <Input
            controlId="classic-draining-timeout"
            type="number"
            disabled={!draining}
            value={drainingTimeout}
            onChange={({ detail }) => setDrainingTimeout(detail.value)}
          />
        </FormField>
        <FormField
          label="Idle timeout"
          controlId="classic-idle-timeout"
          constraintText="1-4000 seconds"
          errorText={hasSubmitted ? idleError : undefined}
        >
          <Input
            controlId="classic-idle-timeout"
            type="number"
            value={idleTimeout}
            onChange={({ detail }) => setIdleTimeout(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

function inRange(text: string, min: number, max: number): boolean {
  const value = Number(text);
  return text.trim() !== '' && Number.isInteger(value) && value >= min && value <= max;
}

export function EditClassicAttributesModal({ loadBalancer, onDismiss }: LoadBalancerModalProps) {
  const attributes = useClassicAttributes(loadBalancer.name);
  if (!attributes.data) {
    return (
      <FormModal
        header="Edit load balancer attributes"
        saving
        onSave={() => {}}
        onDismiss={onDismiss}
      >
        <LoadingState text="Loading attributes" />
      </FormModal>
    );
  }
  return (
    <ClassicAttributesForm
      loadBalancer={loadBalancer}
      attributes={attributes.data}
      onDismiss={onDismiss}
    />
  );
}

export function LoadBalancerTagsModal({ loadBalancer, onDismiss }: LoadBalancerModalProps) {
  const tags = useLoadBalancerTags(loadBalancer.name);
  const save = useLoadBalancingMutation((next: Parameters<typeof loadBalancersApi.setTags>[1]) =>
    loadBalancersApi.setTags(loadBalancer.name, next),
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
