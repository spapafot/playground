import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useFollowLink } from '../../../components/RouterLink';
import { useNotifications } from '../../../shell/notifications';
import { ec2Paths } from '../ec2-paths';
import { useAssociateElasticIp, useElasticIps } from '../elastic-ips/elastic-ips-queries';
import { ChoiceField, useChoice } from '../instances/actions/ChoiceField';
import { ActionModal } from './ActionModal';
import { ipv4AddressesOf } from './ip-address-drafts';
import type { NetworkInterfaceSummary } from './network-interface-types';

interface AssociateAddressModalProps {
  networkInterface: NetworkInterfaceSummary;
  onDismiss: () => void;
}

/** "Associate Elastic IP address" of a network interface: one of the account's free addresses. */
export function AssociateAddressModal({ networkInterface, onDismiss }: AssociateAddressModalProps) {
  const { notify } = useNotifications();
  const followLink = useFollowLink();
  const addresses = useElasticIps();
  const options = (addresses.data ?? [])
    .filter((address) => !address.associationId)
    .map((address) => ({
      value: address.allocationId,
      label: address.publicIp,
      description: address.name ?? undefined,
      tags: [address.allocationId],
    }));
  const { chosenId, setSelectedId } = useChoice(options);
  const associate = useAssociateElasticIp(chosenId ?? '');
  const [privateIpAddress, setPrivateIpAddress] = useState(networkInterface.privateIpAddress);
  const privateAddressOptions = ipv4AddressesOf(networkInterface).map((address) => ({
    value: address,
    label: address,
  }));
  const id = networkInterface.networkInterfaceId;

  function confirm(): void {
    associate.mutate(
      {
        networkInterfaceId: id,
        privateIpAddress: privateIpAddress ?? undefined,
        allowReassociation: false,
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully associated the Elastic IP address with network interface ${id}`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <ActionModal
      header="Associate Elastic IP address"
      confirmLabel="Associate"
      loading={associate.isPending}
      confirmDisabled={!chosenId}
      error={associate.error}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Network interface ID">
          <Box>{id}</Box>
        </FormField>
        {networkInterface.allocationId && (
          <Alert type="info">
            The network interface already has the Elastic IP address {networkInterface.publicIp}. It
            will be disassociated, but it stays allocated to your account.
          </Alert>
        )}
        <ChoiceField
          label="Elastic IP address"
          description="The Elastic IP addresses that are not associated yet."
          placeholder="Select an Elastic IP address"
          empty="No free Elastic IP addresses"
          loadingText="Loading Elastic IP addresses"
          query={addresses}
          options={options}
          chosenId={chosenId}
          onChange={setSelectedId}
        />
        <Link href={ec2Paths.allocateElasticIp} onFollow={followLink}>
          Allocate Elastic IP address
        </Link>
        <FormField
          label="Private IPv4 address"
          description="The address of the network interface that the Elastic IP address maps to."
          controlId="associate-interface-private-address"
        >
          <Select
            controlId="associate-interface-private-address"
            options={privateAddressOptions}
            selectedOption={
              privateAddressOptions.find((option) => option.value === privateIpAddress) ?? null
            }
            onChange={({ detail }) => setPrivateIpAddress(detail.selectedOption.value ?? null)}
          />
        </FormField>
      </SpaceBetween>
    </ActionModal>
  );
}
