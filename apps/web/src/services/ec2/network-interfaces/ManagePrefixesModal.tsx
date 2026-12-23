import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { useSubnets } from '../shared/network-queries';
import { ActionModal } from './ActionModal';
import { useAssignIpv6Prefixes } from './network-interfaces-queries';
import type { NetworkInterfaceSummary } from './network-interface-types';
import {
  EMPTY_PREFIX_DRAFT,
  hasPrefixErrors,
  prefixErrors,
  toPrefixAssignment,
} from './prefix-drafts';
import { PrefixDelegationField } from './PrefixDelegationField';

function AssignedPrefixes({ family, prefixes }: { family: string; prefixes: readonly string[] }) {
  return (
    <FormField label={`Assigned ${family} prefixes`}>
      <Box color={prefixes.length > 0 ? 'inherit' : 'text-status-inactive'}>
        {prefixes.length > 0 ? prefixes.join(', ') : `No ${family} prefixes assigned`}
      </Box>
    </FormField>
  );
}

interface ManagePrefixesModalProps {
  networkInterface: NetworkInterfaceSummary;
  onDismiss: () => void;
}

/** "Manage prefixes": the emulator only adds IPv6 prefixes to an existing network interface. */
export function ManagePrefixesModal({ networkInterface, onDismiss }: ManagePrefixesModalProps) {
  const { notify } = useNotifications();
  const id = networkInterface.networkInterfaceId;
  const subnets = useSubnets(networkInterface.vpcId ?? undefined);
  const assign = useAssignIpv6Prefixes(id);
  const [draft, setDraft] = useState(EMPTY_PREFIX_DRAFT);
  const subnet = subnets.data?.find((item) => item.subnetId === networkInterface.subnetId);
  const errors = prefixErrors('IPv6', draft);
  const assignment = hasPrefixErrors(errors) ? undefined : toPrefixAssignment(draft);

  function save(): void {
    if (!assignment) return;
    assign.mutate(assignment, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully assigned IPv6 prefixes to ${id}` });
        onDismiss();
      },
    });
  }

  return (
    <ActionModal
      header="Manage prefixes"
      confirmLabel="Save"
      loading={assign.isPending}
      confirmDisabled={!assignment}
      error={assign.error}
      onConfirm={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Network interface ID">
          <Box>{id}</Box>
        </FormField>
        <AssignedPrefixes family="IPv4" prefixes={networkInterface.ipv4Prefixes} />
        <AssignedPrefixes family="IPv6" prefixes={networkInterface.ipv6Prefixes} />
        <Alert type="info">
          The emulator only adds IPv6 prefixes to an existing network interface. It cannot change
          IPv4 prefixes or remove a prefix. Assign IPv4 prefixes when you create the network
          interface.
        </Alert>
        {subnets.error && (
          <Alert type="error" header="Failed to load the subnet">
            {subnets.error.message}
          </Alert>
        )}
        {subnet && !subnet.ipv6CidrBlock && (
          <Box color="text-status-inactive">The subnet has no IPv6 CIDR block.</Box>
        )}
        {subnet?.ipv6CidrBlock && (
          <PrefixDelegationField family="IPv6" draft={draft} errors={errors} onChange={setDraft} />
        )}
      </SpaceBetween>
    </ActionModal>
  );
}
