import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useId, useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { formatGiB } from '../../ec2-format';
import type { Ec2QueryArea } from '../../ec2-query-keys';
import { elasticIpsApi } from '../../elastic-ips/elastic-ips-api';
import { useElasticIps } from '../../elastic-ips/elastic-ips-queries';
import { networkInterfacesApi } from '../../network-interfaces/network-interfaces-api';
import { useNetworkInterfaces } from '../../network-interfaces/network-interfaces-queries';
import type { NetworkInterfaceSummary } from '../../network-interfaces/network-interface-types';
import { canDetach } from '../../volumes/volume-format';
import { volumesApi } from '../../volumes/volumes-api';
import { useVolumes } from '../../volumes/volumes-queries';
import type { InstanceSummary } from '../instances-types';
import { InstanceSettingModal } from './InstanceSettingModal';
import { useSaveSetting } from './SettingModals';

interface ActionModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

const ATTACHED_STATE = 'attached';
const AVAILABLE_STATE = 'available';
const PRIMARY_DEVICE_INDEX = 0;
/** An attachment or association shows on the instance, the interface and the address. */
const NETWORK_AREAS: readonly Ec2QueryArea[] = ['instances', 'network-interfaces', 'elastic-ips'];
const STORAGE_AREAS: readonly Ec2QueryArea[] = ['instances', 'volumes'];

/** The one option when there is exactly one, so the common case needs no choice. */
function useChoice(options: readonly SelectProps.Option[]) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const onlyOption = options.length === 1 ? (options[0]?.value ?? null) : null;
  return { chosenId: selectedId ?? onlyOption, setSelectedId };
}

interface ChoiceFieldProps {
  label: string;
  description: string;
  placeholder: string;
  empty: string;
  loadingText: string;
  query: { isPending: boolean; error: ApiError | null };
  options: SelectProps.Option[];
  chosenId: string | null;
  onChange: (id: string) => void;
}

/** One resource of another area to act on, offered as the console offers it: a select. */
function ChoiceField({
  label,
  description,
  placeholder,
  empty,
  loadingText,
  query,
  options,
  chosenId,
  onChange,
}: ChoiceFieldProps) {
  const controlId = useId();
  let statusType: SelectProps['statusType'] = 'finished';
  if (query.isPending) statusType = 'loading';
  else if (query.error) statusType = 'error';
  return (
    <FormField label={label} description={description} controlId={controlId}>
      <Select
        controlId={controlId}
        placeholder={placeholder}
        filteringType="auto"
        empty={empty}
        statusType={statusType}
        loadingText={loadingText}
        errorText={query.error?.message}
        options={options}
        selectedOption={options.find((option) => option.value === chosenId) ?? null}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}

function interfaceOption(networkInterface: NetworkInterfaceSummary): SelectProps.Option {
  return {
    value: networkInterface.networkInterfaceId,
    label: networkInterface.networkInterfaceId,
    description: networkInterface.name ?? (networkInterface.description || undefined),
    tags: [networkInterface.subnetId, networkInterface.privateIpAddress].filter(
      (tag): tag is string => Boolean(tag),
    ),
  };
}

/** "Attach network interface": an available interface in the instance's zone and VPC. */
export function AttachNetworkInterfaceModal({ instance, onDismiss }: ActionModalProps) {
  const interfaces = useNetworkInterfaces();
  const options = (interfaces.data ?? [])
    .filter(
      (networkInterface) =>
        networkInterface.status === AVAILABLE_STATE &&
        networkInterface.availabilityZone === instance.availabilityZone &&
        networkInterface.vpcId === instance.vpcId,
    )
    .map(interfaceOption);
  const choice = useChoice(options);
  const save = useSaveSetting(
    async (networkInterfaceId: string) => {
      await networkInterfacesApi.attachNetworkInterface(networkInterfaceId, instance.instanceId);
    },
    {
      success: `Successfully attached network interface ${choice.chosenId ?? ''}`,
      failure: 'Failed to attach network interface',
    },
    onDismiss,
    NETWORK_AREAS,
  );

  return (
    <InstanceSettingModal
      header="Attach network interface"
      instanceId={instance.instanceId}
      submitLabel="Attach"
      submitDisabled={!choice.chosenId}
      loading={save.isPending}
      onSubmit={() => choice.chosenId && save.submit(choice.chosenId)}
      onDismiss={onDismiss}
    >
      <ChoiceField
        label="Network interface"
        description={`Available network interfaces in ${instance.availabilityZone ?? 'the instance’s Availability Zone'} and ${instance.vpcId ?? 'the instance’s VPC'}.`}
        placeholder="Select a network interface"
        empty="No available network interfaces in this Availability Zone and VPC"
        loadingText="Loading network interfaces"
        query={interfaces}
        options={options}
        chosenId={choice.chosenId}
        onChange={choice.setSelectedId}
      />
    </InstanceSettingModal>
  );
}

/** "Detach network interface": any attached interface but the primary one (device index 0). */
export function DetachNetworkInterfaceModal({ instance, onDismiss }: ActionModalProps) {
  const interfaces = useNetworkInterfaces();
  const options = (interfaces.data ?? [])
    .filter(
      ({ attachment }) =>
        attachment?.instanceId === instance.instanceId &&
        attachment.status === ATTACHED_STATE &&
        attachment.deviceIndex !== PRIMARY_DEVICE_INDEX,
    )
    .map((networkInterface) => ({
      ...interfaceOption(networkInterface),
      labelTag: `Device index ${networkInterface.attachment?.deviceIndex ?? '-'}`,
    }));
  const choice = useChoice(options);
  const save = useSaveSetting(
    (networkInterfaceId: string) =>
      networkInterfacesApi.detachNetworkInterface(networkInterfaceId, false),
    {
      success: `Successfully detached network interface ${choice.chosenId ?? ''}`,
      failure: 'Failed to detach network interface',
    },
    onDismiss,
    NETWORK_AREAS,
  );

  return (
    <InstanceSettingModal
      header="Detach network interface"
      instanceId={instance.instanceId}
      submitLabel="Detach"
      submitDisabled={!choice.chosenId}
      loading={save.isPending}
      onSubmit={() => choice.chosenId && save.submit(choice.chosenId)}
      onDismiss={onDismiss}
    >
      <ChoiceField
        label="Network interface"
        description="The network interfaces attached to this instance. The primary network interface cannot be detached."
        placeholder="Select a network interface"
        empty="No secondary network interfaces are attached to this instance"
        loadingText="Loading network interfaces"
        query={interfaces}
        options={options}
        chosenId={choice.chosenId}
        onChange={choice.setSelectedId}
      />
    </InstanceSettingModal>
  );
}

/** "Disassociate Elastic IP address": one of the addresses associated with the instance. */
export function DisassociateElasticIpModal({ instance, onDismiss }: ActionModalProps) {
  const addresses = useElasticIps();
  const associated = (addresses.data ?? []).filter(
    (address) => address.instanceId === instance.instanceId && address.associationId,
  );
  const options = associated.map((address) => ({
    value: address.allocationId,
    label: address.publicIp,
    description: address.name ?? undefined,
    tags: [address.allocationId],
  }));
  const choice = useChoice(options);
  const save = useSaveSetting(
    (allocationId: string) => {
      const address = associated.find((candidate) => candidate.allocationId === allocationId);
      return elasticIpsApi.disassociateAddress(allocationId, address?.associationId ?? '');
    },
    {
      success: 'Elastic IP address disassociated successfully.',
      failure: 'Failed to disassociate Elastic IP address',
    },
    onDismiss,
    NETWORK_AREAS,
  );

  return (
    <InstanceSettingModal
      header="Disassociate Elastic IP address"
      instanceId={instance.instanceId}
      submitLabel="Disassociate"
      submitDisabled={!choice.chosenId}
      loading={save.isPending}
      onSubmit={() => choice.chosenId && save.submit(choice.chosenId)}
      onDismiss={onDismiss}
    >
      <ChoiceField
        label="Elastic IP address"
        description="The Elastic IP addresses associated with this instance."
        placeholder="Select an Elastic IP address"
        empty="No Elastic IP addresses are associated with this instance"
        loadingText="Loading Elastic IP addresses"
        query={addresses}
        options={options}
        chosenId={choice.chosenId}
        onChange={choice.setSelectedId}
      />
    </InstanceSettingModal>
  );
}

/**
 * "Detach volume": a volume attached to the instance. The root volume is offered only while the
 * instance is stopped: the emulator would leave a running instance without block devices.
 */
export function DetachVolumeModal({ instance, onDismiss }: ActionModalProps) {
  const volumes = useVolumes();
  const options = (volumes.data ?? []).flatMap((volume) => {
    const attachment = volume.attachments.find(
      (candidate) => candidate.instanceId === instance.instanceId,
    );
    if (attachment?.state !== ATTACHED_STATE) return [];
    // The instance's own state is fresher than the one the volume list was read with
    if (!canDetach({ ...attachment, instanceState: instance.state })) return [];
    return [
      {
        value: volume.volumeId,
        label: volume.volumeId,
        description: volume.name ?? undefined,
        tags: [attachment.device ?? '-', formatGiB(volume.sizeGiB)],
      },
    ];
  });
  const choice = useChoice(options);
  const save = useSaveSetting(
    (volumeId: string) => volumesApi.detachVolume(volumeId, { force: false }),
    {
      success: `Successfully detached volume ${choice.chosenId ?? ''}.`,
      failure: `Failed to detach volume ${choice.chosenId ?? ''}`,
    },
    onDismiss,
    STORAGE_AREAS,
  );

  return (
    <InstanceSettingModal
      header="Detach volume"
      instanceId={instance.instanceId}
      submitLabel="Detach"
      submitDisabled={!choice.chosenId}
      loading={save.isPending}
      onSubmit={() => choice.chosenId && save.submit(choice.chosenId)}
      onDismiss={onDismiss}
    >
      <ChoiceField
        label="Volume"
        description="The EBS volumes attached to this instance. The root volume can be detached only while the instance is stopped."
        placeholder="Select a volume"
        empty="No volumes can be detached from this instance"
        loadingText="Loading volumes"
        query={volumes}
        options={options}
        chosenId={choice.chosenId}
        onChange={choice.setSelectedId}
      />
    </InstanceSettingModal>
  );
}
