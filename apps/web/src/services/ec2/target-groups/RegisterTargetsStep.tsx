import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { formatValue } from '../ec2-format';
import { InstanceTable } from '../load-balancers/InstancePicker';
import { validatePort } from '../load-balancers/listener-protocols';
import { useInstanceOptions } from '../load-balancers/load-balancers-queries';
import { isSingleTargetType, SingleTargetField, validateSingleTarget } from './SingleTargetField';
import type { TargetInput, TargetType } from './target-group-types';
import { validateIpAddress } from './TargetGroupModals';

/** What step 2 needs from step 1. */
export interface TargetsStepSettings {
  targetType: TargetType;
  vpcId: string | null;
  port: string;
}

/** The targets of step 2. A Lambda or load balancer group has one, picked by its ARN. */
export interface TargetsDraft {
  pending: TargetInput[];
  singleTargetId: string;
}

export const NO_TARGETS: TargetsDraft = { pending: [], singleTargetId: '' };

/** The step is optional, so only an unusable function ARN stops it. */
export function validateTargets(targetType: TargetType, draft: TargetsDraft): string | undefined {
  if (!isSingleTargetType(targetType) || !draft.singleTargetId.trim()) return undefined;
  return validateSingleTarget(targetType, draft.singleTargetId);
}

/** Step 2 for instances and IP addresses: targets are collected first, then sent together. */
function PendingTargets({
  settings,
  pending,
  onPendingChange,
}: {
  settings: TargetsStepSettings;
  pending: TargetInput[];
  onPendingChange: (targets: TargetInput[]) => void;
}) {
  const instances = useInstanceOptions();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [port, setPort] = useState(settings.port);
  const [ipAddress, setIpAddress] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [selectedPending, setSelectedPending] = useState<TargetInput[]>([]);
  const portError = validatePort(port);
  const available = (instances.data ?? []).filter((instance) => instance.vpcId === settings.vpcId);
  const nameOf = (id: string) =>
    instances.data?.find((instance) => instance.instanceId === id)?.name ?? null;
  const zoneOf = (id: string) =>
    instances.data?.find((instance) => instance.instanceId === id)?.availabilityZone ?? null;

  function includeAsPending(ids: string[]): void {
    setShowErrors(true);
    if (portError || ids.length === 0) return;
    const added = ids
      .map((id) => ({ id, port: Number(port) }))
      .filter(
        (target) =>
          !pending.some((existing) => existing.id === target.id && existing.port === target.port),
      );
    onPendingChange([...pending, ...added]);
    setSelectedIds([]);
    setIpAddress('');
    setShowErrors(false);
  }

  const ipError = validateIpAddress(ipAddress);
  const portField = (
    <FormField
      label={settings.targetType === 'instance' ? 'Ports for the selected instances' : 'Ports'}
      controlId="pending-targets-port"
      description="Ports for routing traffic to the selected instances."
      constraintText="1-65535"
      errorText={showErrors ? portError : undefined}
    >
      <Input
        controlId="pending-targets-port"
        type="number"
        inputMode="numeric"
        value={port}
        onChange={({ detail }) => setPort(detail.value)}
      />
    </FormField>
  );

  return (
    <SpaceBetween size="l">
      {settings.targetType === 'instance' ? (
        <SpaceBetween size="m">
          <InstanceTable
            instances={available}
            loading={instances.isPending}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            filterable
            header={
              <Header variant="h2" counter={`(${available.length})`}>
                Available instances
              </Header>
            }
            empty={
              <EmptyState
                title="No instances"
                description="There are no running or stopped instances in this VPC."
              />
            }
          />
          <SpaceBetween direction="horizontal" size="m" alignItems="end">
            {portField}
            <Button
              formAction="none"
              disabled={selectedIds.length === 0}
              onClick={() => includeAsPending(selectedIds)}
            >
              Include as pending below
            </Button>
          </SpaceBetween>
        </SpaceBetween>
      ) : (
        <Container header={<Header variant="h2">IP addresses</Header>}>
          <SpaceBetween direction="horizontal" size="m" alignItems="end">
            <FormField
              label="IP address"
              controlId="pending-target-ip"
              errorText={showErrors ? ipError : undefined}
            >
              <Input
                controlId="pending-target-ip"
                placeholder="172.31.0.10"
                value={ipAddress}
                onChange={({ detail }) => setIpAddress(detail.value)}
              />
            </FormField>
            {portField}
            <Button
              formAction="none"
              onClick={() => {
                setShowErrors(true);
                if (!ipError) includeAsPending([ipAddress.trim()]);
              }}
            >
              Include as pending below
            </Button>
          </SpaceBetween>
        </Container>
      )}
      <Table
        items={pending}
        trackBy={(target) => `${target.id}:${target.port ?? ''}`}
        selectionType="multi"
        selectedItems={selectedPending}
        onSelectionChange={({ detail }) => setSelectedPending(detail.selectedItems)}
        ariaLabels={{
          selectionGroupLabel: 'Pending targets selection',
          allItemsSelectionLabel: () => 'Select all pending targets',
          itemSelectionLabel: (_selection, target) => `Select pending ${target.id}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${pending.length})`}
            description="Review targets"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  formAction="none"
                  disabled={selectedPending.length === 0}
                  onClick={() => {
                    onPendingChange(pending.filter((target) => !selectedPending.includes(target)));
                    setSelectedPending([]);
                  }}
                >
                  Remove
                </Button>
                <Button
                  formAction="none"
                  disabled={pending.length === 0}
                  onClick={() => {
                    onPendingChange([]);
                    setSelectedPending([]);
                  }}
                >
                  Remove all pending
                </Button>
              </SpaceBetween>
            }
          >
            Targets
          </Header>
        }
        empty={
          <EmptyState
            title="No pending targets"
            description="Include targets as pending above to register them with the target group."
          />
        }
        columnDefinitions={[
          {
            id: 'id',
            header: settings.targetType === 'instance' ? 'Instance ID' : 'IP address',
            cell: (target) => target.id,
            isRowHeader: true,
          },
          ...(settings.targetType === 'instance'
            ? [
                {
                  id: 'name',
                  header: 'Name',
                  cell: (target: TargetInput) => formatValue(nameOf(target.id)),
                },
                {
                  id: 'zone',
                  header: 'Zone',
                  cell: (target: TargetInput) => formatValue(zoneOf(target.id)),
                },
              ]
            : []),
          { id: 'port', header: 'Port', cell: (target) => formatValue(target.port) },
        ]}
      />
    </SpaceBetween>
  );
}

/** Step 2 "Register targets" of Create target group. */
export function RegisterTargetsStep({
  settings,
  draft,
  onChange,
  showErrors,
}: {
  settings: TargetsStepSettings;
  draft: TargetsDraft;
  onChange: (draft: TargetsDraft) => void;
  showErrors: boolean;
}) {
  const { targetType } = settings;
  if (isSingleTargetType(targetType)) {
    return (
      <Container header={<Header variant="h2">Register targets</Header>}>
        <SingleTargetField
          targetType={targetType}
          vpcId={settings.vpcId}
          port={targetType === 'alb' ? Number(settings.port) : null}
          value={draft.singleTargetId}
          onChange={(singleTargetId) => onChange({ ...draft, singleTargetId })}
          errorText={showErrors ? validateTargets(targetType, draft) : undefined}
          isOptional
        />
      </Container>
    );
  }
  return (
    <PendingTargets
      settings={settings}
      pending={draft.pending}
      onPendingChange={(pending) => onChange({ ...draft, pending })}
    />
  );
}
