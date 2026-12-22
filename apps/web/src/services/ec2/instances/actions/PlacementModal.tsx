import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useState } from 'react';

import { usePlacementGroups } from '../../placement-groups/placement-groups-queries';
import { instancesApi } from '../instances-api';
import type {
  InstanceDetail,
  InstanceSummary,
  PlacementInput,
  PlacementTenancy,
} from '../instances-types';
import { InstanceDetailGate, InstanceSettingModal } from './InstanceSettingModal';
import { useSaveSetting } from './SettingModals';

const HEADER = 'Modify instance placement';
const PARTITION_STRATEGY = 'partition';
const NO_GROUP_OPTION: SelectProps.Option = { value: '', label: 'None' };
const TENANCY_OPTIONS: ReadonlyArray<SelectProps.Option & { value: PlacementTenancy }> = [
  { value: 'default', label: 'Shared', description: 'Runs on shared hardware' },
  { value: 'dedicated', label: 'Dedicated', description: 'Runs on hardware for your account only' },
];
/** An instance on a Dedicated Host cannot go back to shared hardware. */
const HOST_TENANCY_OPTIONS: typeof TENANCY_OPTIONS = [
  { value: 'host', label: 'Dedicated host', description: 'Runs on a Dedicated Host' },
];

interface ActionModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

function PlacementForm({
  instance,
  onDismiss,
}: {
  instance: InstanceDetail;
  onDismiss: () => void;
}) {
  const placementGroups = usePlacementGroups();
  const tenancyOptions = instance.tenancy === 'host' ? HOST_TENANCY_OPTIONS : TENANCY_OPTIONS;
  const [tenancy, setTenancy] = useState<PlacementTenancy>(
    tenancyOptions.find((option) => option.value === instance.tenancy)?.value ?? 'default',
  );
  const [groupName, setGroupName] = useState(instance.placementGroupName ?? '');
  const [partitionText, setPartitionText] = useState(String(instance.partitionNumber ?? ''));
  const save = useSaveSetting(
    (placement: PlacementInput) => instancesApi.setPlacement(instance.instanceId, placement),
    {
      success: `Successfully modified the placement of ${instance.instanceId}`,
      failure: 'Failed to modify the instance placement',
    },
    onDismiss,
  );
  const groupOptions = [
    NO_GROUP_OPTION,
    ...(placementGroups.data ?? []).map((group) => ({
      value: group.groupName,
      label: group.groupName,
      description: group.strategy ?? undefined,
    })),
  ];
  const group = placementGroups.data?.find((candidate) => candidate.groupName === groupName);
  const partitionCount =
    group?.strategy === PARTITION_STRATEGY ? (group.partitionCount ?? 1) : null;
  const partitionNumber = Number(partitionText);
  const partitionError =
    partitionCount !== null &&
    partitionText !== '' &&
    !(
      Number.isInteger(partitionNumber) &&
      partitionNumber >= 1 &&
      partitionNumber <= partitionCount
    )
      ? `Enter a whole number from 1 to ${partitionCount}.`
      : undefined;

  function submit(): void {
    if (partitionError) return;
    save.submit({
      tenancy,
      placementGroupName: groupName || null,
      partitionNumber:
        partitionCount !== null && partitionText !== '' ? partitionNumber : undefined,
    });
  }

  return (
    <InstanceSettingModal
      header={HEADER}
      instanceId={instance.instanceId}
      submitDisabled={partitionError !== undefined}
      loading={save.isPending}
      onSubmit={submit}
      onDismiss={onDismiss}
    >
      <FormField label="Tenancy" controlId="placement-tenancy">
        <Select
          controlId="placement-tenancy"
          options={[...tenancyOptions]}
          selectedOption={tenancyOptions.find((option) => option.value === tenancy) ?? null}
          onChange={({ detail }) =>
            setTenancy(
              tenancyOptions.find((option) => option.value === detail.selectedOption.value)
                ?.value ?? 'default',
            )
          }
        />
      </FormField>
      <FormField label="Placement group" controlId="placement-group">
        <Select
          controlId="placement-group"
          filteringType="auto"
          statusType={placementGroups.isPending ? 'loading' : 'finished'}
          loadingText="Loading placement groups"
          options={groupOptions}
          selectedOption={groupOptions.find((option) => option.value === groupName) ?? null}
          onChange={({ detail }) => {
            setGroupName(detail.selectedOption.value ?? '');
            setPartitionText('');
          }}
        />
      </FormField>
      {partitionCount !== null && (
        <FormField
          label="Partition number"
          description="EC2 chooses the partition when you leave it empty."
          errorText={partitionError}
          controlId="placement-partition"
        >
          <Input
            controlId="placement-partition"
            type="number"
            inputMode="numeric"
            value={partitionText}
            onChange={({ detail }) => setPartitionText(detail.value)}
          />
        </FormField>
      )}
    </InstanceSettingModal>
  );
}

/** "Modify instance placement": tenancy and placement group of a stopped instance. */
export function PlacementModal({ instance, onDismiss }: ActionModalProps) {
  return (
    <InstanceDetailGate header={HEADER} instanceId={instance.instanceId} onDismiss={onDismiss}>
      {(detail) => <PlacementForm instance={detail} onDismiss={onDismiss} />}
    </InstanceDetailGate>
  );
}
