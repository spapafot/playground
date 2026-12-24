import type { SelectProps } from '@cloudscape-design/components/select';

import { useAutoScalingGroups } from '../../auto-scaling-groups/auto-scaling-groups-queries';
import type { AutoScalingGroupSummary } from '../../auto-scaling-groups/auto-scaling-groups-types';
import type { Ec2QueryArea } from '../../ec2-query-keys';
import { instancesApi } from '../instances-api';
import type { InstanceSummary } from '../instances-types';
import { ChoiceField, useChoice } from './ChoiceField';
import { InstanceSettingModal } from './InstanceSettingModal';
import { useSaveSetting } from './SettingModals';

// A group registers its new instance with its target groups
const GROUP_AREAS: readonly Ec2QueryArea[] = ['instances', 'auto-scaling-groups', 'target-groups'];

/** Why Auto Scaling would refuse the instance, or undefined when the group can take it. */
function refusalOf(group: AutoScalingGroupSummary, instance: InstanceSummary): string | undefined {
  const zone = instance.availabilityZone;
  if (zone && !group.availabilityZones.includes(zone)) {
    return `The group does not use the Availability Zone ${zone}.`;
  }
  return group.desiredCapacity >= group.maxSize
    ? `The group is at its maximum capacity of ${group.maxSize}.`
    : undefined;
}

function groupOption(
  group: AutoScalingGroupSummary,
  instance: InstanceSummary,
): SelectProps.Option {
  const refusal = refusalOf(group, instance);
  return {
    value: group.name,
    label: group.name,
    description: `Desired capacity ${group.desiredCapacity}, maximum capacity ${group.maxSize}`,
    tags: group.availabilityZones,
    disabled: refusal !== undefined,
    disabledReason: refusal,
  };
}

/** "Attach to Auto Scaling Group": the group takes the running instance as one of its own. */
export function AttachToAutoScalingGroupModal({
  instance,
  onDismiss,
}: {
  instance: InstanceSummary;
  onDismiss: () => void;
}) {
  const groups = useAutoScalingGroups();
  const options = (groups.data ?? []).map((group) => groupOption(group, instance));
  const choice = useChoice(options.filter((option) => !option.disabled));
  const save = useSaveSetting(
    (groupName: string) => instancesApi.attachToAutoScalingGroup(instance.instanceId, groupName),
    {
      success: `Successfully attached ${instance.instanceId} to Auto Scaling group ${choice.chosenId ?? ''}`,
      failure: 'Failed to attach the instance to the Auto Scaling group',
    },
    onDismiss,
    GROUP_AREAS,
  );

  return (
    <InstanceSettingModal
      header="Attach to Auto Scaling Group"
      instanceId={instance.instanceId}
      submitLabel="Attach"
      submitDisabled={!choice.chosenId}
      loading={save.isPending}
      error={save.error}
      onSubmit={() => choice.chosenId && save.submit(choice.chosenId)}
      onDismiss={onDismiss}
    >
      <ChoiceField
        label="Auto Scaling group"
        description="The desired capacity of the group goes up by one. The group can later terminate the instance, for example when it scales in."
        placeholder="Select an Auto Scaling group"
        empty="No Auto Scaling groups"
        loadingText="Loading Auto Scaling groups"
        query={groups}
        options={options}
        chosenId={choice.chosenId}
        onChange={choice.setSelectedId}
      />
    </InstanceSettingModal>
  );
}
