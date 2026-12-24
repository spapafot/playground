import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import { useDisableTransfers, useEnableTransfers } from './elastic-ips-queries';
import type { ElasticIpSummary } from './elastic-ip-types';

const ACCOUNT_ID_PATTERN = /^\d{12}$/;

type TransferType = 'single' | 'multiple';

const TRANSFER_TYPE_ITEMS = [
  {
    value: 'single',
    label: 'Single account',
    description: 'Transfer the Elastic IP addresses to one AWS account.',
  },
  {
    value: 'multiple',
    label: 'Multiple accounts',
    description: 'Transfer each Elastic IP address to an AWS account of its own.',
  },
];

function countLabel(addresses: readonly ElasticIpSummary[]): string {
  return addresses.length === 1
    ? `Elastic IP address ${addresses[0]?.publicIp}`
    : `${addresses.length} Elastic IP addresses`;
}

interface TransferFailure {
  address: ElasticIpSummary;
  error: ApiError;
}

function FailureAlert({ failures }: { failures: readonly TransferFailure[] }) {
  if (failures.length === 0) return null;
  return (
    <Alert type="error">
      {failures.map(({ address, error }) => (
        <div key={address.allocationId}>
          {address.publicIp}: {error.message}
        </div>
      ))}
    </Alert>
  );
}

function AddressList({ addresses }: { addresses: readonly ElasticIpSummary[] }) {
  return (
    <ul>
      {addresses.map((address) => (
        <li key={address.allocationId}>
          <b>{address.publicIp}</b> ({address.allocationId})
        </li>
      ))}
    </ul>
  );
}

interface TransferModalProps {
  addresses: readonly ElasticIpSummary[];
  onDismiss: () => void;
}

/** "Enable transfers"; stays open with the reason of every address that failed. */
export function EnableTransfersModal({ addresses, onDismiss }: TransferModalProps) {
  const { notify } = useNotifications();
  const enable = useEnableTransfers();
  // A retry only repeats what failed
  const [remaining, setRemaining] = useState(addresses);
  const [transferType, setTransferType] = useState<TransferType>('single');
  const [sharedAccountId, setSharedAccountId] = useState('');
  const [accountIds, setAccountIds] = useState<Readonly<Record<string, string>>>({});
  const [isChecked, setIsChecked] = useState(false);

  const isSingleAccount = transferType === 'single';
  const offers = remaining.map((address) => ({
    address,
    accountId: (isSingleAccount
      ? sharedAccountId
      : (accountIds[address.allocationId] ?? '')
    ).trim(),
  }));
  const accountIdError = (accountId: string) =>
    isChecked && !ACCOUNT_ID_PATTERN.test(accountId.trim())
      ? 'Enter an account ID of 12 digits.'
      : undefined;

  function confirm(): void {
    setIsChecked(true);
    if (!offers.every(({ accountId }) => ACCOUNT_ID_PATTERN.test(accountId))) return;
    enable.mutate(offers, {
      onSuccess: ({ succeeded, failures }) => {
        if (succeeded.length > 0) {
          notify({
            type: 'success',
            content: `Successfully enabled the transfer of ${countLabel(succeeded.map(({ address }) => address))}`,
          });
        }
        if (failures.length === 0) onDismiss();
        else setRemaining(failures.map(({ item }) => item.address));
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Enable transfers"
      confirmationText="enable"
      fieldLabel="Enter enable to confirm."
      confirmLabel="Submit"
      loading={enable.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <FailureAlert
          failures={(enable.data?.failures ?? []).map(({ item, error }) => ({
            address: item.address,
            error,
          }))}
        />
        <Box variant="p">
          The other account has seven days to accept the transfer. Until then the addresses stay in
          this account.
        </Box>
        <AddressList addresses={remaining} />
        {addresses.length > 1 && (
          <FormField label="Transfer type">
            <RadioGroup
              value={transferType}
              items={TRANSFER_TYPE_ITEMS}
              onChange={({ detail }) => setTransferType(detail.value as TransferType)}
            />
          </FormField>
        )}
        {isSingleAccount ? (
          <FormField label="Transfer account ID" errorText={accountIdError(sharedAccountId)}>
            <Input
              value={sharedAccountId}
              inputMode="numeric"
              onChange={({ detail }) => setSharedAccountId(detail.value)}
            />
          </FormField>
        ) : (
          offers.map(({ address, accountId }) => (
            <FormField
              key={address.allocationId}
              label={`Transfer account ID for ${address.publicIp}`}
              errorText={accountIdError(accountId)}
            >
              <Input
                value={accountIds[address.allocationId] ?? ''}
                inputMode="numeric"
                onChange={({ detail }) =>
                  setAccountIds((current) => ({
                    ...current,
                    [address.allocationId]: detail.value,
                  }))
                }
              />
            </FormField>
          ))
        )}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}

/** "Disable transfers", for addresses with a pending transfer. */
export function DisableTransfersModal({ addresses, onDismiss }: TransferModalProps) {
  const { notify } = useNotifications();
  const disable = useDisableTransfers();
  const [remaining, setRemaining] = useState(addresses);

  function confirm(): void {
    disable.mutate(remaining, {
      onSuccess: ({ succeeded, failures }) => {
        if (succeeded.length > 0) {
          notify({
            type: 'success',
            content: `Successfully disabled the transfer of ${countLabel(succeeded)}`,
          });
        }
        if (failures.length === 0) onDismiss();
        else setRemaining(failures.map(({ item }) => item));
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Disable transfers"
      confirmationText="disable"
      fieldLabel="Enter disable to confirm."
      confirmLabel="Submit"
      loading={disable.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <FailureAlert
          failures={(disable.data?.failures ?? []).map(({ item, error }) => ({
            address: item,
            error,
          }))}
        />
        <Box variant="p">The other account can no longer accept these Elastic IP addresses.</Box>
        <AddressList addresses={remaining} />
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
