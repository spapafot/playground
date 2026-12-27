import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useMemo, useState } from 'react';

import { formatValue } from '../../ec2-format';
import type { InstanceTypeSummary } from '../../shared/ec2-shared-types';
import { useInstanceTypes } from '../../shared/instance-types-queries';
import { instancesApi } from '../instances-api';
import type { InstanceSummary } from '../instances-types';
import { InstanceSettingModal } from './InstanceSettingModal';
import { useSaveSetting } from './SettingModals';

interface ChangeInstanceTypeModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

function toOption(type: InstanceTypeSummary): SelectProps.Option {
  return {
    value: type.instanceType,
    label: type.instanceType,
    description: `${formatValue(type.vcpus)} vCPU, ${formatValue(type.memoryGiB)} GiB Memory`,
  };
}

function architecturesOf(type: InstanceTypeSummary | undefined): string[] {
  return type?.architecture?.split(', ') ?? [];
}

/**
 * The types that the instance can have: its zone offers them, or the emulator refuses its next
 * start, and they run the architecture of its AMI, or EC2 refuses the change.
 */
export function offeredTypeOptions(
  types: readonly InstanceTypeSummary[],
  { availabilityZone, instanceType }: Pick<InstanceSummary, 'availabilityZone' | 'instanceType'>,
): SelectProps.Option[] {
  const current = architecturesOf(types.find((type) => type.instanceType === instanceType));
  return types
    .filter((type) => !availabilityZone || type.availabilityZones.includes(availabilityZone))
    .filter(
      (type) =>
        current.length === 0 || architecturesOf(type).some((each) => current.includes(each)),
    )
    .sort((first, second) => first.instanceType.localeCompare(second.instanceType))
    .map(toOption);
}

export function ChangeInstanceTypeModal({ instance, onDismiss }: ChangeInstanceTypeModalProps) {
  const instanceTypes = useInstanceTypes();
  const [instanceType, setInstanceType] = useState(instance.instanceType ?? '');
  const options = useMemo(
    () => offeredTypeOptions(instanceTypes.data?.instanceTypes ?? [], instance),
    [instanceTypes.data, instance],
  );
  const save = useSaveSetting(
    (type: string) => instancesApi.setInstanceType(instance.instanceId, type),
    {
      success: `Successfully changed the instance type of ${instance.instanceId} to ${instanceType}`,
      failure: 'Failed to change the instance type',
    },
    onDismiss,
  );

  return (
    <InstanceSettingModal
      header="Change instance type"
      instanceId={instance.instanceId}
      submitLabel="Apply"
      submitDisabled={!instanceType || instanceType === instance.instanceType}
      loading={save.isPending}
      error={save.error}
      onSubmit={() => save.submit(instanceType)}
      onDismiss={onDismiss}
    >
      <FormField label="Current instance type">{formatValue(instance.instanceType)}</FormField>
      <FormField
        label="New instance type"
        description={`The instance types offered in ${formatValue(instance.availabilityZone)} with the architecture of the current one.`}
        controlId="new-instance-type"
      >
        <Select
          controlId="new-instance-type"
          filteringType="auto"
          virtualScroll
          placeholder="Choose an instance type"
          statusType={
            instanceTypes.isPending ? 'loading' : instanceTypes.error ? 'error' : 'finished'
          }
          loadingText="Loading instance types"
          errorText={instanceTypes.error?.message}
          selectedOption={options.find((option) => option.value === instanceType) ?? null}
          options={options}
          onChange={({ detail }) => setInstanceType(detail.selectedOption.value ?? '')}
        />
      </FormField>
    </InstanceSettingModal>
  );
}
