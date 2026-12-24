import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import { useState } from 'react';

import { useFollowLink } from '../../../../components/RouterLink';
import { ec2Paths } from '../../ec2-paths';
import type { Ec2QueryArea } from '../../ec2-query-keys';
import { elasticIpsApi } from '../../elastic-ips/elastic-ips-api';
import { useElasticIps } from '../../elastic-ips/elastic-ips-queries';
import { ipv4AddressesOf } from '../../network-interfaces/ip-address-drafts';
import { useNetworkInterfaces } from '../../network-interfaces/network-interfaces-queries';
import type { InstanceSummary } from '../instances-types';
import { ChoiceField, useChoice } from './ChoiceField';
import { InstanceSettingModal } from './InstanceSettingModal';
import { useSaveSetting } from './SettingModals';

const HEADER = 'Associate Elastic IP address';
const PRIMARY_DEVICE_INDEX = 0;
const NETWORK_AREAS: readonly Ec2QueryArea[] = ['instances', 'network-interfaces', 'elastic-ips'];

interface ActionModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

/** "Associate Elastic IP address": one of the account's free addresses. */
export function AssociateElasticIpModal({ instance, onDismiss }: ActionModalProps) {
  const followLink = useFollowLink();
  const addresses = useElasticIps();
  const interfaces = useNetworkInterfaces();
  const [privateIpAddress, setPrivateIpAddress] = useState<string | null>(null);
  const options = (addresses.data ?? [])
    .filter((address) => !address.associationId)
    .map((address) => ({
      value: address.allocationId,
      label: address.publicIp,
      description: address.name ?? undefined,
      tags: [address.allocationId],
    }));
  const choice = useChoice(options);
  const primaryInterface = interfaces.data?.find(
    (candidate) =>
      candidate.attachment?.instanceId === instance.instanceId &&
      candidate.attachment.deviceIndex === PRIMARY_DEVICE_INDEX,
  );
  const privateAddressOptions = (primaryInterface ? ipv4AddressesOf(primaryInterface) : []).map(
    (address) => ({ value: address, label: address }),
  );
  const chosenPrivateAddress = privateIpAddress ?? instance.privateIpAddress;
  const save = useSaveSetting(
    async (allocationId: string) => {
      await elasticIpsApi.associateAddress(allocationId, {
        instanceId: instance.instanceId,
        privateIpAddress: privateIpAddress ?? undefined,
        allowReassociation: false,
      });
    },
    {
      success: `Successfully associated the Elastic IP address with instance ${instance.instanceId}`,
      failure: 'Failed to associate Elastic IP address',
    },
    onDismiss,
    NETWORK_AREAS,
  );

  return (
    <InstanceSettingModal
      header={HEADER}
      instanceId={instance.instanceId}
      submitLabel="Associate"
      submitDisabled={!choice.chosenId}
      loading={save.isPending}
      error={save.error}
      onSubmit={() => choice.chosenId && save.submit(choice.chosenId)}
      onDismiss={onDismiss}
    >
      <ChoiceField
        label="Elastic IP address"
        description="The Elastic IP addresses that are not associated yet."
        placeholder="Select an Elastic IP address"
        empty="No free Elastic IP addresses"
        loadingText="Loading Elastic IP addresses"
        query={addresses}
        options={options}
        chosenId={choice.chosenId}
        onChange={choice.setSelectedId}
      />
      <Link href={ec2Paths.allocateElasticIp} onFollow={followLink}>
        Allocate Elastic IP address
      </Link>
      {privateAddressOptions.length > 1 && (
        <FormField
          label="Private IP address"
          description="The address of the primary network interface that the Elastic IP address maps to."
          controlId="associate-private-address"
        >
          <Select
            controlId="associate-private-address"
            options={privateAddressOptions}
            selectedOption={
              privateAddressOptions.find((option) => option.value === chosenPrivateAddress) ?? null
            }
            onChange={({ detail }) => setPrivateIpAddress(detail.selectedOption.value ?? null)}
          />
        </FormField>
      )}
    </InstanceSettingModal>
  );
}
