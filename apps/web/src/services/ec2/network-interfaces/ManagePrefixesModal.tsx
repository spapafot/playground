import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { useSubnets } from '../shared/network-queries';
import { ActionModal } from './ActionModal';
import { AssignedItemRow, toggled } from './AssignedItemRow';
import { useChangeIpv6Prefixes } from './network-interfaces-queries';
import type { NetworkInterfaceSummary } from './network-interface-types';
import {
  EMPTY_PREFIX_DRAFT,
  hasPrefixErrors,
  prefixErrors,
  toPrefixAssignment,
} from './prefix-drafts';
import { PrefixDelegationField } from './PrefixDelegationField';

function NoPrefixes({ family }: { family: string }) {
  return <Box color="text-status-inactive">No {family} prefixes assigned</Box>;
}

interface ManagePrefixesModalProps {
  networkInterface: NetworkInterfaceSummary;
  onDismiss: () => void;
}

/** "Manage prefixes": the emulator cannot change the IPv4 prefixes of an existing interface. */
export function ManagePrefixesModal({ networkInterface, onDismiss }: ManagePrefixesModalProps) {
  const { notify } = useNotifications();
  const id = networkInterface.networkInterfaceId;
  const subnets = useSubnets(networkInterface.vpcId ?? undefined);
  const change = useChangeIpv6Prefixes(id);
  const [marked, setMarked] = useState<string[]>([]);
  const [draft, setDraft] = useState(EMPTY_PREFIX_DRAFT);
  const subnet = subnets.data?.find((item) => item.subnetId === networkInterface.subnetId);
  const errors = prefixErrors('IPv6', draft);
  const { ipv4Prefixes, ipv6Prefixes } = networkInterface;
  // A prefix that was unassigned elsewhere has no row to undo, and would fail every save
  const unassigned = marked.filter((prefix) => ipv6Prefixes.includes(prefix));
  const assignment = toPrefixAssignment(draft);
  const hasChanges = unassigned.length > 0 || assignment !== undefined;

  function save(): void {
    change.mutate(
      { unassign: unassigned, assign: assignment },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully updated the IPv6 prefixes of ${id}` });
          onDismiss();
        },
      },
    );
  }

  return (
    <ActionModal
      header="Manage prefixes"
      confirmLabel="Save"
      loading={change.isPending}
      confirmDisabled={!hasChanges || hasPrefixErrors(errors)}
      error={change.error}
      onConfirm={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Network interface ID">
          <Box>{id}</Box>
        </FormField>
        <FormField label="Assigned IPv4 prefixes">
          {ipv4Prefixes.length > 0 ? (
            <Box>{ipv4Prefixes.join(', ')}</Box>
          ) : (
            <NoPrefixes family="IPv4" />
          )}
        </FormField>
        <FormField label="Assigned IPv6 prefixes">
          <SpaceBetween size="xs">
            {ipv6Prefixes.length === 0 && <NoPrefixes family="IPv6" />}
            {ipv6Prefixes.map((prefix) => (
              <AssignedItemRow
                key={prefix}
                item={prefix}
                isUnassigned={unassigned.includes(prefix)}
                onToggle={() => setMarked(toggled(unassigned, prefix))}
              />
            ))}
          </SpaceBetween>
        </FormField>
        <Alert type="info">
          The emulator cannot change the IPv4 prefixes of an existing network interface: assign them
          when you create the network interface.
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
