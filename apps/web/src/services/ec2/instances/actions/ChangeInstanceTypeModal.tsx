import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useMemo, useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatValue } from '../../ec2-format';
import type { InstanceTypeSummary } from '../../shared/ec2-shared-types';
import { useInstanceTypes } from '../../shared/instance-types-queries';
import { instancesApi } from '../instances-api';
import { useUpdateInstance } from '../instances-queries';
import type { InstanceSummary } from '../instances-types';
import { InstanceSettingModal } from './InstanceSettingModal';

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

/** The types the instance's zone offers: the emulator refuses the others at the next start. */
export function offeredTypeOptions(
  types: readonly InstanceTypeSummary[],
  availabilityZone: string | null,
): SelectProps.Option[] {
  return types
    .filter((type) => !availabilityZone || type.availabilityZones.includes(availabilityZone))
    .sort((first, second) => first.instanceType.localeCompare(second.instanceType))
    .map(toOption);
}

export function ChangeInstanceTypeModal({ instance, onDismiss }: ChangeInstanceTypeModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const instanceTypes = useInstanceTypes();
  const [instanceType, setInstanceType] = useState(instance.instanceType ?? '');
  const options = useMemo(
    () => offeredTypeOptions(instanceTypes.data?.instanceTypes ?? [], instance.availabilityZone),
    [instanceTypes.data, instance.availabilityZone],
  );
  const update = useUpdateInstance((type: string) =>
    instancesApi.setInstanceType(instance.instanceId, type),
  );

  function submit(): void {
    update.mutate(instanceType, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully changed the instance type of ${instance.instanceId} to ${instanceType}`,
        });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to change the instance type'),
    });
  }

  return (
    <InstanceSettingModal
      header="Change instance type"
      instanceId={instance.instanceId}
      submitLabel="Apply"
      submitDisabled={!instanceType || instanceType === instance.instanceType}
      loading={update.isPending}
      onSubmit={submit}
      onDismiss={onDismiss}
    >
      <FormField label="Current instance type">{formatValue(instance.instanceType)}</FormField>
      <FormField
        label="New instance type"
        description={`The instance types offered in ${formatValue(instance.availabilityZone)}.`}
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
