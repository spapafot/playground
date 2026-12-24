import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { EmptyState } from '../../../components/EmptyState';
import { FormModal } from '../../../components/FormModal';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { parseWholeNumber, WHOLE_NUMBER_ERROR } from './asg-forms';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import { useGroupMutation, useWarmPool } from './auto-scaling-groups-queries';
import type {
  AutoScalingGroupSummary,
  WarmPoolInput,
  WarmPoolState,
  WarmPoolSummary,
} from './auto-scaling-groups-types';
import { useGroupDialogChange } from './use-group-change';

const DETAIL_COLUMNS = 4;

const STATE_OPTIONS: Array<{ value: WarmPoolState; label: string; description: string }> = [
  { value: 'Stopped', label: 'Stopped', description: 'You pay only for the volumes.' },
  {
    value: 'Running',
    label: 'Running',
    description: 'Ready at once, at the price of an instance.',
  },
  {
    value: 'Hibernated',
    label: 'Hibernated',
    description: 'Keeps the memory. The launch template must turn on hibernation.',
  },
];

interface WarmPoolModalProps {
  group: AutoScalingGroupSummary;
  /** null for a new pool. */
  warmPool: WarmPoolSummary | null;
  onDismiss: () => void;
}

function WarmPoolModal({ group, warmPool, onDismiss }: WarmPoolModalProps) {
  // Kept as loaded: an edit sends only what the user changed since then
  const [loaded] = useState(warmPool);
  const isEdit = loaded !== null;
  const loadedMax = loaded?.maxPreparedCapacity ?? null;
  const [poolState, setPoolState] = useState<WarmPoolState>(
    (loaded?.poolState as WarmPoolState | null | undefined) ?? 'Stopped',
  );
  const [minSize, setMinSize] = useState(String(loaded?.minSize ?? 0));
  const [maxPrepared, setMaxPrepared] = useState(loadedMax === null ? '' : String(loadedMax));
  const [reuseOnScaleIn, setReuseOnScaleIn] = useState(loaded?.reuseOnScaleIn ?? false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const {
    save,
    isSaving,
    error: saveError,
  } = useGroupDialogChange({
    change: (input: WarmPoolInput) => {
      if (!loaded) return autoScalingGroupsApi.createWarmPool(group.name, input);
      const nextMax = input.maxPreparedCapacity ?? null;
      return autoScalingGroupsApi.updateWarmPool(group.name, {
        minSize: input.minSize === loaded.minSize ? undefined : input.minSize,
        maxPreparedCapacity: nextMax === loadedMax ? undefined : nextMax,
        poolState: input.poolState === loaded.poolState ? undefined : input.poolState,
        reuseOnScaleIn:
          input.reuseOnScaleIn === loaded.reuseOnScaleIn ? undefined : input.reuseOnScaleIn,
      });
    },
    success: `Successfully ${isEdit ? 'updated' : 'created'} the warm pool of ${group.name}.`,
    failure: `Failed to ${isEdit ? 'update' : 'create'} the warm pool`,
    onDone: onDismiss,
  });
  const min = parseWholeNumber(minSize);
  const hasMax = maxPrepared.trim() !== '';
  const max = parseWholeNumber(maxPrepared);

  function submit(): void {
    setIsSubmitted(true);
    if (min === null || (hasMax && max === null)) return;
    save({ minSize: min, maxPreparedCapacity: max ?? undefined, poolState, reuseOnScaleIn });
  }

  return (
    <FormModal
      header={isEdit ? 'Edit warm pool' : 'Create warm pool'}
      saveLabel={isEdit ? 'Update' : 'Create'}
      saving={isSaving}
      error={saveError}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Warm pool instance state">
          <Select
            options={STATE_OPTIONS}
            selectedOption={STATE_OPTIONS.find((option) => option.value === poolState) ?? null}
            onChange={({ detail }) => setPoolState(detail.selectedOption.value as WarmPoolState)}
          />
        </FormField>
        <FormField
          label="Minimum warm pool size"
          description="The pool always keeps at least this many instances."
          errorText={isSubmitted && min === null ? WHOLE_NUMBER_ERROR : undefined}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={minSize}
            onChange={({ detail }) => setMinSize(detail.value)}
          />
        </FormField>
        <FormField
          label="Maximum prepared capacity - optional"
          description="Instances of the group and the pool together."
          constraintText={`Leave empty to use the max desired capacity of the group (${group.maxSize}).`}
          errorText={isSubmitted && hasMax && max === null ? WHOLE_NUMBER_ERROR : undefined}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={maxPrepared}
            onChange={({ detail }) => setMaxPrepared(detail.value)}
          />
        </FormField>
        <Checkbox
          checked={reuseOnScaleIn}
          description="Without it, a scale in terminates the instances."
          onChange={({ detail }) => setReuseOnScaleIn(detail.checked)}
        >
          Reuse on scale in: return instances to the warm pool
        </Checkbox>
      </SpaceBetween>
    </FormModal>
  );
}

function WarmPoolDetails({ warmPool }: { warmPool: WarmPoolSummary }) {
  return (
    <SpaceBetween size="l">
      <KeyValuePairs
        columns={DETAIL_COLUMNS}
        items={[
          { label: 'Warm pool instance state', value: formatValue(warmPool.poolState) },
          { label: 'Minimum warm pool size', value: String(warmPool.minSize) },
          {
            label: 'Maximum prepared capacity',
            value:
              warmPool.maxPreparedCapacity === null
                ? "Equal to the group's max desired capacity"
                : String(warmPool.maxPreparedCapacity),
          },
          { label: 'Reuse on scale in', value: warmPool.reuseOnScaleIn ? 'On' : 'Off' },
        ]}
      />
      <Table
        variant="embedded"
        items={warmPool.instances}
        trackBy="instanceId"
        header={
          <Header variant="h3" counter={`(${warmPool.instances.length})`}>
            Warm pool instances
          </Header>
        }
        columnDefinitions={[
          {
            id: 'instanceId',
            header: 'Instance ID',
            cell: (instance) => (
              <RouterLink href={ec2Paths.instance(instance.instanceId)}>
                {instance.instanceId}
              </RouterLink>
            ),
            isRowHeader: true,
          },
          {
            id: 'lifecycle',
            header: 'Lifecycle',
            cell: (instance) => formatValue(instance.lifecycleState),
          },
          {
            id: 'instanceType',
            header: 'Instance type',
            cell: (instance) => formatValue(instance.instanceType),
          },
          {
            id: 'availabilityZone',
            header: 'Availability Zone',
            cell: (instance) => formatValue(instance.availabilityZone),
          },
        ]}
        empty={
          <EmptyState
            title="No warm pool instances"
            description="The pool fills up to the maximum prepared capacity."
          />
        }
      />
    </SpaceBetween>
  );
}

/** "Warm pool" of the Instance management tab: instances prepared for the next scale out. */
export function WarmPool({ group }: { group: AutoScalingGroupSummary }) {
  const { data: warmPool, error, isPending, refetch } = useWarmPool(group.name);
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const deletion = useGroupMutation(() => autoScalingGroupsApi.deleteWarmPool(group.name));
  const isGoingAway = warmPool?.status != null;

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="warm pool" onRetry={() => void refetch()} />
    );
  }
  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            description={isGoingAway ? 'The warm pool is being deleted.' : undefined}
            actions={
              warmPool ? (
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    ariaLabel="Edit warm pool"
                    disabled={isGoingAway}
                    onClick={() => setDialog('edit')}
                  >
                    Edit
                  </Button>
                  <Button
                    ariaLabel="Delete warm pool"
                    disabled={isGoingAway}
                    onClick={() => setDialog('delete')}
                  >
                    Delete
                  </Button>
                </SpaceBetween>
              ) : (
                <Button disabled={isPending} onClick={() => setDialog('edit')}>
                  Create warm pool
                </Button>
              )
            }
          >
            Warm pool
          </Header>
        }
      >
        {warmPool ? (
          <WarmPoolDetails warmPool={warmPool} />
        ) : (
          <EmptyState
            title={isPending ? 'Loading warm pool' : 'No warm pool'}
            description={
              isPending ? '' : 'A warm pool keeps instances prepared, so a scale out is faster.'
            }
          />
        )}
      </Container>
      {dialog === 'edit' && (
        <WarmPoolModal
          group={group}
          warmPool={warmPool ?? null}
          onDismiss={() => setDialog(null)}
        />
      )}
      {dialog === 'delete' && (
        <DeleteResourceModal
          resourceType="warm pool"
          name={`of ${group.name}`}
          deletion={deletion}
          variables={undefined}
          onDismiss={() => setDialog(null)}
        >
          The instances of the pool are terminated.
        </DeleteResourceModal>
      )}
    </>
  );
}
