import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { AvailabilityZoneSelect } from '../components/AvailabilityZoneSelect';
import { ActionModal } from '../network-interfaces/ActionModal';
import { wholeNumberError } from '../shared/whole-number';
import { reservedInstancesApi } from './reserved-instances-api';
import { useReservedInstancesChange } from './reserved-instances-queries';
import { isUnchanged, MAX_INSTANCES } from './reserved-instances-rules';
import type { ReservedInstances, ReservedInstancesScope } from './reserved-instances-types';

const SCOPE_OPTIONS: (SelectProps.Option & { value: ReservedInstancesScope })[] = [
  { value: 'Region', label: 'Region' },
  { value: 'Availability Zone', label: 'Availability Zone' },
];

interface TargetDraft {
  key: number;
  scope: ReservedInstancesScope;
  zone: string | null;
  count: string;
}

function toDraft(reserved: ReservedInstances, key: number): TargetDraft {
  return {
    key,
    scope: reserved.scope ?? 'Region',
    zone: reserved.availabilityZone,
    count: String(reserved.instanceCount),
  };
}

interface ModifyReservedInstancesModalProps {
  reservedInstances: readonly ReservedInstances[];
  onDismiss: () => void;
}

/** Moves Reserved Instances between scopes and zones, and splits or merges them. */
export function ModifyReservedInstancesModal({
  reservedInstances,
  onDismiss,
}: ModifyReservedInstancesModalProps) {
  const { notify } = useNotifications();
  const modify = useReservedInstancesChange(reservedInstancesApi.modify);
  const [targets, setTargets] = useState<TargetDraft[]>(() => reservedInstances.map(toDraft));
  const [nextKey, setNextKey] = useState(reservedInstances.length);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const total = reservedInstances.reduce((sum, reserved) => sum + reserved.instanceCount, 0);
  const assigned = targets.reduce((sum, target) => sum + (Number(target.count) || 0), 0);
  const configurations = targets.map((target) => ({
    scope: target.scope,
    availabilityZone: target.scope === 'Availability Zone' ? (target.zone ?? undefined) : undefined,
    instanceCount: Number(target.count),
  }));

  function findError(): string | null {
    if (targets.some((target) => wholeNumberError(target.count, 1, MAX_INSTANCES))) {
      return 'Enter a count of at least 1 in each row.';
    }
    if (targets.some((target) => target.scope === 'Availability Zone' && !target.zone)) {
      return 'Select an Availability Zone in each row with that scope.';
    }
    if (assigned !== total) return `The counts must add up to ${total}.`;
    return isUnchanged(reservedInstances, configurations)
      ? 'Change a scope, an Availability Zone or a count.'
      : null;
  }
  const error = findError();

  function change(key: number, update: Partial<TargetDraft>): void {
    setTargets(targets.map((target) => (target.key === key ? { ...target, ...update } : target)));
  }

  function add(): void {
    setTargets([...targets, { key: nextKey, scope: 'Region', zone: null, count: '1' }]);
    setNextKey(nextKey + 1);
  }

  function submit(): void {
    setHasSubmitted(true);
    if (error) return;
    modify.mutate(
      {
        reservedInstancesIds: reservedInstances.map((reserved) => reserved.reservedInstancesId),
        targetConfigurations: configurations,
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: 'Successfully submitted the modification of your Reserved Instances',
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <ActionModal
      header="Modify Reserved Instances"
      confirmLabel="Submit modifications"
      size="large"
      loading={modify.isPending}
      error={modify.error}
      onConfirm={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box>
          EC2 retires {reservedInstances.length === 1 ? 'this purchase' : 'these purchases'} and
          creates new Reserved Instances with the configurations below. The terms and the end date
          stay the same. Tags are not copied.
        </Box>
        <Table
          variant="embedded"
          items={targets}
          trackBy={(target) => String(target.key)}
          columnDefinitions={[
            {
              id: 'scope',
              header: 'Scope',
              cell: (target) => (
                <Select
                  ariaLabel={`Scope of row ${targets.indexOf(target) + 1}`}
                  expandToViewport
                  options={SCOPE_OPTIONS}
                  selectedOption={
                    SCOPE_OPTIONS.find((option) => option.value === target.scope) ?? null
                  }
                  onChange={({ detail }) =>
                    change(target.key, {
                      scope: detail.selectedOption.value as ReservedInstancesScope,
                    })
                  }
                />
              ),
            },
            {
              id: 'zone',
              header: 'Availability Zone',
              cell: (target) =>
                target.scope === 'Region' ? (
                  '-'
                ) : (
                  <AvailabilityZoneSelect
                    ariaLabel={`Availability Zone of row ${targets.indexOf(target) + 1}`}
                    selectedZone={target.zone}
                    onChange={(zone) => change(target.key, { zone })}
                  />
                ),
            },
            {
              id: 'type',
              header: 'Instance type',
              cell: () => reservedInstances[0]?.instanceType ?? '-',
            },
            {
              id: 'count',
              header: 'Count',
              cell: (target) => (
                <Input
                  type="number"
                  inputMode="numeric"
                  ariaLabel={`Count of row ${targets.indexOf(target) + 1}`}
                  value={target.count}
                  onChange={({ detail }) => change(target.key, { count: detail.value })}
                />
              ),
            },
            {
              id: 'remove',
              header: 'Actions',
              minWidth: 110,
              cell: (target) => (
                <Button
                  variant="inline-link"
                  ariaLabel={`Remove row ${targets.indexOf(target) + 1}`}
                  disabled={targets.length === 1}
                  onClick={() => setTargets(targets.filter((other) => other !== target))}
                >
                  Remove
                </Button>
              ),
            },
          ]}
          footer={
            <SpaceBetween direction="horizontal" size="s" alignItems="center">
              <Button disabled={targets.length >= total} onClick={add}>
                Add
              </Button>
              <Box color="text-body-secondary">
                {assigned} of {total} Reserved Instances assigned
              </Box>
            </SpaceBetween>
          }
        />
        {hasSubmitted && error && <Box color="text-status-error">{error}</Box>}
      </SpaceBetween>
    </ActionModal>
  );
}
