import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useInstanceTypes } from '../shared/instance-types-queries';
import { useSubnets } from '../shared/network-queries';
import { ActionModal } from './ActionModal';
import {
  addedAddressErrors,
  addressCountAfter,
  EMPTY_IP_ADDRESS_DRAFT,
  hasChanges,
  ipv4AddressesOf,
  toIpAddressChange,
  validateNewIpv4,
  validateNewIpv6,
  type AddressFamilyDraft,
  type IpAddressDraft,
} from './ip-address-drafts';
import { useChangeIpAddresses, useInstanceOptions } from './network-interfaces-queries';
import type { NetworkInterfaceSummary } from './network-interface-types';

const HEADER = 'Manage IP addresses';
const ADDRESS_ROW_GRID = [{ colspan: 8 }, { colspan: 4 }];

interface AddressFamilyFieldProps {
  family: 'IPv4' | 'IPv6';
  /** The addresses that stay unless they are unassigned; the primary one first. */
  existing: readonly string[];
  primaryAddress?: string | null;
  /** The emulator can give up IPv4 addresses only. */
  canUnassign: boolean;
  draft: AddressFamilyDraft;
  errors: ReadonlyArray<string | null>;
  /** How many addresses one interface of the instance's type holds, when it is known. */
  limit: number | null;
  /** Says why no address can be assigned; hides the button. */
  unavailableText?: string;
  onChange: (draft: AddressFamilyDraft) => void;
}

function AddressFamilyField({
  family,
  existing,
  primaryAddress,
  canUnassign,
  draft,
  errors,
  limit,
  unavailableText,
  onChange,
}: AddressFamilyFieldProps) {
  const isAtLimit = limit !== null && addressCountAfter(draft, existing.length) >= limit;
  const setAdded = (index: number, address: string) =>
    onChange({
      ...draft,
      added: draft.added.map((current, position) => (position === index ? address : current)),
    });

  return (
    <FormField
      label={`${family} addresses`}
      constraintText={
        limit === null || unavailableText
          ? undefined
          : `The instance type allows up to ${limit} ${family} ${limit === 1 ? 'address' : 'addresses'} on a network interface.`
      }
    >
      <SpaceBetween size="xs">
        {existing.length === 0 && draft.added.length === 0 && !unavailableText && (
          <Box color="text-status-inactive">No {family} addresses assigned</Box>
        )}
        {existing.map((address) => {
          const isUnassigned = draft.unassigned.includes(address);
          return (
            <Grid key={address} gridDefinition={ADDRESS_ROW_GRID}>
              <Box
                padding={{ top: 'xxs' }}
                color={isUnassigned ? 'text-status-inactive' : 'inherit'}
              >
                {address}
                {isUnassigned && ' (will be unassigned)'}
              </Box>
              {address === primaryAddress || !canUnassign ? (
                <Box padding={{ top: 'xxs' }} color="text-body-secondary">
                  {address === primaryAddress ? 'Primary' : 'Assigned'}
                </Box>
              ) : (
                <Button
                  ariaLabel={`${isUnassigned ? 'Undo unassign' : 'Unassign'} ${address}`}
                  onClick={() =>
                    onChange({
                      ...draft,
                      unassigned: isUnassigned
                        ? draft.unassigned.filter((other) => other !== address)
                        : [...draft.unassigned, address],
                    })
                  }
                >
                  {isUnassigned ? 'Undo' : 'Unassign'}
                </Button>
              )}
            </Grid>
          );
        })}
        {draft.added.map((address, index) => (
          <Grid key={`new-${index}`} gridDefinition={ADDRESS_ROW_GRID}>
            <FormField errorText={errors[index] ?? undefined}>
              <Input
                ariaLabel={`New ${family} address ${index + 1}`}
                placeholder="Auto-assign"
                value={address}
                onChange={({ detail }) => setAdded(index, detail.value)}
              />
            </FormField>
            <Button
              ariaLabel={`Remove new ${family} address ${index + 1}`}
              onClick={() =>
                onChange({
                  ...draft,
                  added: draft.added.filter((_address, position) => position !== index),
                })
              }
            >
              Remove
            </Button>
          </Grid>
        ))}
        {unavailableText ? (
          <Box color="text-status-inactive">{unavailableText}</Box>
        ) : (
          <Button
            ariaLabel={`Assign new ${family} address`}
            disabled={isAtLimit}
            disabledReason={
              isAtLimit ? 'The network interface holds as many addresses as it can.' : undefined
            }
            onClick={() => onChange({ ...draft, added: [...draft.added, ''] })}
          >
            Assign new IP address
          </Button>
        )}
      </SpaceBetween>
    </FormField>
  );
}

function toInterfaceOption(networkInterface: NetworkInterfaceSummary): SelectProps.Option {
  return {
    value: networkInterface.networkInterfaceId,
    label: networkInterface.networkInterfaceId,
    description: networkInterface.description || undefined,
    tags: networkInterface.privateIpAddress ? [networkInterface.privateIpAddress] : undefined,
  };
}

interface ManageIpAddressesModalProps {
  /** One interface, or all of an instance's: then the first field chooses one. */
  networkInterfaces: readonly NetworkInterfaceSummary[];
  onDismiss: () => void;
}

/** "Manage IP addresses" of the instance and the network interface Actions menus. */
export function ManageIpAddressesModal({
  networkInterfaces,
  onDismiss,
}: ManageIpAddressesModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selectedId, setSelectedId] = useState(networkInterfaces[0]?.networkInterfaceId ?? '');
  const [draft, setDraft] = useState<IpAddressDraft>(EMPTY_IP_ADDRESS_DRAFT);
  const change = useChangeIpAddresses(selectedId);
  const instances = useInstanceOptions();
  const instanceTypes = useInstanceTypes();
  const networkInterface = networkInterfaces.find(
    (candidate) => candidate.networkInterfaceId === selectedId,
  );
  const subnets = useSubnets(networkInterface?.vpcId ?? undefined);
  if (!networkInterface) return null;

  const subnet = subnets.data?.find((item) => item.subnetId === networkInterface.subnetId);
  const instanceType = instances.data?.find(
    (instance) => instance.instanceId === networkInterface.attachment?.instanceId,
  )?.instanceType;
  const limits = instanceTypes.data?.instanceTypes.find(
    (type) => type.instanceType === instanceType,
  )?.details;
  const ipv4Addresses = ipv4AddressesOf(networkInterface);
  const ipv4Errors = addedAddressErrors(draft.ipv4, ipv4Addresses, (address) =>
    validateNewIpv4(address, subnet?.cidrBlock ?? null),
  );
  const ipv6Errors = addedAddressErrors(
    draft.ipv6,
    networkInterface.ipv6Addresses,
    validateNewIpv6,
  );
  const hasErrors = [...ipv4Errors, ...ipv6Errors].some(Boolean);

  function save(): void {
    change.mutate(toIpAddressChange(draft), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully updated the IP addresses of ${selectedId}`,
        });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to update the IP addresses'),
    });
  }

  return (
    <ActionModal
      header={HEADER}
      confirmLabel="Save"
      loading={change.isPending}
      confirmDisabled={!hasChanges(draft) || hasErrors}
      onConfirm={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {networkInterfaces.length === 1 ? (
          <FormField label="Network interface ID">
            <Box>{selectedId}</Box>
          </FormField>
        ) : (
          <FormField
            label="Network interface"
            description="Changes apply to one network interface at a time."
            controlId="manage-ip-interface"
          >
            <Select
              controlId="manage-ip-interface"
              options={networkInterfaces.map(toInterfaceOption)}
              selectedOption={toInterfaceOption(networkInterface)}
              onChange={({ detail }) => {
                setSelectedId(detail.selectedOption.value ?? '');
                setDraft(EMPTY_IP_ADDRESS_DRAFT);
              }}
            />
          </FormField>
        )}
        <AddressFamilyField
          family="IPv4"
          existing={ipv4Addresses}
          primaryAddress={networkInterface.privateIpAddress}
          canUnassign
          draft={draft.ipv4}
          errors={ipv4Errors}
          limit={limits?.ipv4AddressesPerInterface ?? null}
          onChange={(ipv4) => setDraft({ ...draft, ipv4 })}
        />
        <AddressFamilyField
          family="IPv6"
          existing={networkInterface.ipv6Addresses}
          canUnassign={false}
          draft={draft.ipv6}
          errors={ipv6Errors}
          limit={limits?.ipv6AddressesPerInterface ?? null}
          unavailableText={
            subnet && !subnet.ipv6CidrBlock ? 'The subnet has no IPv6 CIDR block.' : undefined
          }
          onChange={(ipv6) => setDraft({ ...draft, ipv6 })}
        />
        <Checkbox
          checked={draft.allowReassignment}
          description="An address in use on another network interface moves to this one."
          onChange={({ detail }) => setDraft({ ...draft, allowReassignment: detail.checked })}
        >
          Allow secondary private IPv4 addresses to be reassigned
        </Checkbox>
        {subnets.error && (
          <Alert type="error" header="Failed to load the subnet">
            {subnets.error.message}
          </Alert>
        )}
      </SpaceBetween>
    </ActionModal>
  );
}
