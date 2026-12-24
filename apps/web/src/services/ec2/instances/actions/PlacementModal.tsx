import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useState } from 'react';

import { HOST_TENANCY } from '../../dedicated-hosts/dedicated-host-rules';
import { DedicatedHostSelect } from '../../dedicated-hosts/DedicatedHostSelect';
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
type TenancyOption = SelectProps.Option & { value: PlacementTenancy };
const HOST_OPTION: TenancyOption = {
  value: HOST_TENANCY,
  label: 'Dedicated host',
  description: 'Runs on a Dedicated Host',
};
const TENANCY_OPTIONS: readonly TenancyOption[] = [
  { value: 'default', label: 'Shared', description: 'Runs on shared hardware' },
  { value: 'dedicated', label: 'Dedicated', description: 'Runs on hardware for your account only' },
  HOST_OPTION,
];
/** An instance on a Dedicated Host cannot go back to shared hardware. */
const HOST_TENANCY_OPTIONS: readonly TenancyOption[] = [HOST_OPTION];
type Affinity = NonNullable<PlacementInput['affinity']>;
const AFFINITY_OPTIONS: ReadonlyArray<SelectProps.Option & { value: Affinity }> = [
  { value: 'default', label: 'Off', description: 'Can start again on another host' },
  { value: 'host', label: 'Host', description: 'Always starts again on this host' },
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
  const tenancyOptions = instance.tenancy === HOST_TENANCY ? HOST_TENANCY_OPTIONS : TENANCY_OPTIONS;
  const [loaded] = useState({
    tenancy: tenancyOptions.find((option) => option.value === instance.tenancy)?.value ?? 'default',
    hostId: instance.hostId,
    affinity: (instance.affinity === 'host' ? 'host' : 'default') as Affinity,
    groupName: instance.placementGroupName ?? '',
    partitionText: String(instance.partitionNumber ?? ''),
  });
  const [tenancy, setTenancy] = useState<PlacementTenancy>(loaded.tenancy);
  const [hostId, setHostId] = useState(loaded.hostId);
  const [affinity, setAffinity] = useState(loaded.affinity);
  const [groupName, setGroupName] = useState(loaded.groupName);
  const [partitionText, setPartitionText] = useState(loaded.partitionText);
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

  const usesHost = tenancy === HOST_TENANCY;
  const groupError =
    usesHost && groupName
      ? 'An instance on a Dedicated Host cannot be in a placement group.'
      : undefined;
  const isIncomplete = Boolean(partitionError || groupError) || (usesHost && !hostId);

  function submit(): void {
    if (isIncomplete) return;
    const isTenancyChanged =
      tenancy !== loaded.tenancy ||
      (usesHost && (hostId !== loaded.hostId || affinity !== loaded.affinity));
    const isGroupChanged = groupName !== loaded.groupName || partitionText !== loaded.partitionText;
    save.submit({
      ...(isTenancyChanged && { tenancy }),
      ...(isTenancyChanged && usesHost && hostId && { hostId, affinity }),
      ...(isGroupChanged && { placementGroupName: groupName || null }),
      ...(isGroupChanged && partitionCount !== null && partitionText !== '' && { partitionNumber }),
    });
  }

  return (
    <InstanceSettingModal
      header={HEADER}
      instanceId={instance.instanceId}
      submitDisabled={isIncomplete}
      loading={save.isPending}
      error={save.error}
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
      {usesHost && (
        <DedicatedHostSelect
          controlId="placement-host"
          label="Host ID"
          needs={{
            instanceType: instance.instanceType,
            availabilityZone: instance.availabilityZone,
          }}
          selectedId={hostId}
          onChange={setHostId}
        />
      )}
      {usesHost && (
        <FormField label="Affinity" controlId="placement-affinity">
          <Select
            controlId="placement-affinity"
            options={[...AFFINITY_OPTIONS]}
            selectedOption={AFFINITY_OPTIONS.find((option) => option.value === affinity) ?? null}
            onChange={({ detail }) =>
              setAffinity(detail.selectedOption.value === 'host' ? 'host' : 'default')
            }
          />
        </FormField>
      )}
      <FormField label="Placement group" controlId="placement-group" errorText={groupError}>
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
