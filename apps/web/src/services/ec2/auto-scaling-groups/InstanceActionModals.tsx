import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormModal } from '../../../components/FormModal';
import { lookupStatusProps } from '../components/network-select-status';
import { useInstances } from '../instances/instances-queries';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import { useAutoScalingGroups } from './auto-scaling-groups-queries';
import type { AutoScalingGroupSummary, LeavingInstancesInput } from './auto-scaling-groups-types';
import { chosenOptions, deselectLabel } from './GroupFields';
import { useGroupDialogChange } from './use-group-change';

/** Auto Scaling moves at most this many instances per call. */
export const MAX_MOVED_INSTANCES = 20;

function countInstances(count: number): string {
  return count === 1 ? '1 instance' : `${count} instances`;
}

const STANDBY_STATE = 'Standby';

const LEAVING_TEXTS = {
  detach: {
    header: 'Detach instances',
    save: 'Detach',
    explanation: 'keeps running, outside the group and its target groups.',
    explanationOfMany: 'keep running, outside the group and its target groups.',
    success: 'detached',
    failure: 'Failed to detach the instances',
  },
  standby: {
    header: 'Set to Standby',
    save: 'Set to Standby',
    explanation: 'stays in the group, but gets no traffic and no health checks.',
    explanationOfMany: 'stay in the group, but get no traffic and no health checks.',
    success: 'set to Standby',
    failure: 'Failed to set the instances to Standby',
  },
} as const;

interface LeavingInstancesModalProps {
  group: AutoScalingGroupSummary;
  instanceIds: string[];
  type: keyof typeof LEAVING_TEXTS;
  onDismiss: () => void;
}

/** Detach and Set to Standby: both take instances out of service, with or without a replacement. */
export function LeavingInstancesModal({
  group,
  instanceIds,
  type,
  onDismiss,
}: LeavingInstancesModalProps) {
  const texts = LEAVING_TEXTS[type];
  const [isReplacing, setIsReplacing] = useState(false);
  // Read once: a detached instance is gone from the group before the dialog closes
  const [standbyCount] = useState(
    () =>
      group.instances.filter(
        (instance) =>
          instanceIds.includes(instance.instanceId) && instance.lifecycleState === STANDBY_STATE,
      ).length,
  );
  const countedInstances = instanceIds.length - standbyCount;
  const {
    save,
    isSaving,
    error: saveError,
  } = useGroupDialogChange({
    change: (input: LeavingInstancesInput) =>
      type === 'detach'
        ? autoScalingGroupsApi.detachInstances(group.name, input)
        : autoScalingGroupsApi.enterStandby(group.name, input),
    success: `Successfully ${texts.success}: ${instanceIds.join(', ')}.`,
    failure: texts.failure,
    onDone: onDismiss,
  });

  return (
    <FormModal
      header={texts.header}
      saveLabel={texts.save}
      saving={isSaving}
      error={saveError}
      onSave={() =>
        save({
          instanceIds,
          decrementDesiredCapacity: countedInstances > 0 && !isReplacing,
        })
      }
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <Box>
          {instanceIds.join(', ')}{' '}
          {instanceIds.length === 1 ? texts.explanation : texts.explanationOfMany}
        </Box>
        {standbyCount > 0 && (
          <Box>
            Instances in standby do not count in the desired capacity, and the group launches no
            replacement for them.
          </Box>
        )}
        {countedInstances > 0 && (
          <Checkbox
            checked={isReplacing}
            description={
              isReplacing
                ? 'The desired capacity stays as it is.'
                : `The desired capacity goes down by ${countedInstances}.`
            }
            onChange={({ detail }) => setIsReplacing(detail.checked)}
          >
            {countedInstances === 1
              ? 'Launch a new instance to replace it'
              : 'Launch new instances to replace them'}
          </Checkbox>
        )}
      </SpaceBetween>
    </FormModal>
  );
}

interface AttachInstancesModalProps {
  group: AutoScalingGroupSummary;
  onDismiss: () => void;
}

/** Adds running instances to the group, which raises its desired capacity. */
export function AttachInstancesModal({ group, onDismiss }: AttachInstancesModalProps) {
  const instances = useInstances();
  const groups = useAutoScalingGroups();
  const [instanceIds, setInstanceIds] = useState<string[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const {
    save,
    isSaving,
    error: saveError,
  } = useGroupDialogChange({
    change: (ids: string[]) => autoScalingGroupsApi.attachInstances(group.name, ids),
    success: (ids) =>
      `Successfully attached ${countInstances(ids.length)} to Auto Scaling group ${group.name}.`,
    failure: `Failed to attach instances to Auto Scaling group ${group.name}`,
    onDone: onDismiss,
  });
  const grouped = new Set(
    (groups.data ?? []).flatMap((item) => item.instances.map((instance) => instance.instanceId)),
  );
  // The other instances would be refused: a group takes running instances of its own zones
  const options: MultiselectProps.Option[] = (instances.data ?? [])
    .filter(
      (instance) =>
        instance.state === 'running' &&
        !grouped.has(instance.instanceId) &&
        group.availabilityZones.includes(instance.availabilityZone ?? ''),
    )
    .map((instance) => ({
      value: instance.instanceId,
      label: instance.name ? `${instance.instanceId} (${instance.name})` : instance.instanceId,
      description: instance.availabilityZone ?? undefined,
    }));
  const room = group.maxSize - group.desiredCapacity;
  let error: string | undefined;
  if (instanceIds.length === 0) error = 'Choose at least one instance.';
  else if (instanceIds.length > MAX_MOVED_INSTANCES) {
    error = `Choose at most ${MAX_MOVED_INSTANCES} instances.`;
  } else if (instanceIds.length > room) {
    error = `The group has room for ${countInstances(Math.max(room, 0))}. Raise its max desired capacity first.`;
  }

  function submit(): void {
    setIsSubmitted(true);
    if (!error) save(instanceIds);
  }

  return (
    <FormModal
      header="Attach instances"
      saveLabel="Attach"
      saving={isSaving}
      error={saveError}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <FormField
        label="Instances"
        description="Running instances in the Availability Zones of the group. Each one raises the desired capacity by 1."
        errorText={isSubmitted ? error : undefined}
      >
        <Multiselect
          placeholder="Select instances"
          filteringType="auto"
          deselectAriaLabel={deselectLabel}
          empty="No instances to attach"
          options={options}
          selectedOptions={chosenOptions(
            options,
            instanceIds,
            instances.isSuccess && groups.isSuccess,
          )}
          onChange={({ detail }) =>
            setInstanceIds(detail.selectedOptions.map((option) => option.value ?? ''))
          }
          {...lookupStatusProps(instances, 'Loading instances')}
        />
      </FormField>
    </FormModal>
  );
}
