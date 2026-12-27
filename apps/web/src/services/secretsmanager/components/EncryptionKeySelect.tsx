import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Link from '@cloudscape-design/components/link';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { kmsPaths } from '../../kms/kms-paths';
import { useEncryptionKeys } from '../secretsmanager-queries';
import {
  DEFAULT_KEY_ALIAS,
  encryptionKeyOptionLabel,
  formatLastUpdated,
} from '../secretsmanager-format';

// Select values are strings; the default key is sent as no KmsKeyId at all
const DEFAULT_OPTION_VALUE = DEFAULT_KEY_ALIAS;
const DEFAULT_OPTION: SelectProps.Option = {
  value: DEFAULT_OPTION_VALUE,
  label: DEFAULT_KEY_ALIAS,
};

interface EncryptionKeySelectProps {
  /** The KmsKeyId to send, or null for aws/secretsmanager. */
  value: string | null;
  onChange: (kmsKeyId: string | null) => void;
  ariaLabel?: string;
  /** The console's refresh label, for example "Refresh encryption key list for eu-west-1". */
  refreshAriaLabel?: string;
  disabled?: boolean;
  /** Links to the KMS console. Not for a replica: its key is in another Region. */
  offersNewKey?: boolean;
}

/**
 * The console's encryption key picker: aws/secretsmanager first, then the enabled customer
 * managed keys, with a refresh button, "Add new key" and "Last updated".
 */
export function EncryptionKeySelect({
  value,
  onChange,
  ariaLabel = 'Encryption key',
  refreshAriaLabel = 'Refresh encryption key list',
  disabled = false,
  offersNewKey = false,
}: EncryptionKeySelectProps) {
  const keys = useEncryptionKeys();
  const customerOptions: SelectProps.Option[] = (keys.data ?? [])
    .filter((key) => !key.isDefault && key.keyId)
    .map((key) => ({
      value: key.keyId ?? '',
      label: encryptionKeyOptionLabel(key),
      description: key.keyArn ?? undefined,
    }));
  const options = [DEFAULT_OPTION, ...customerOptions];
  // A key the list does not have (deleted, or still loading) still shows what is stored
  const selectedOption: SelectProps.Option =
    value === null
      ? DEFAULT_OPTION
      : (customerOptions.find((option) => option.value === value) ?? { value, label: value });

  return (
    <SpaceBetween direction="horizontal" size="xs" alignItems="center">
      <Select
        selectedOption={selectedOption}
        options={options}
        ariaLabel={ariaLabel}
        placeholder="Enter a KMS Key"
        filteringType="auto"
        disabled={disabled}
        statusType={keys.isPending ? 'loading' : keys.error ? 'error' : 'finished'}
        loadingText="Loading encryption keys"
        errorText={keys.error ? `Failed to load encryption keys: ${keys.error.message}` : undefined}
        recoveryText="Retry"
        onLoadItems={() => {
          if (keys.error) void keys.refetch();
        }}
        onChange={({ detail }) => {
          const next = detail.selectedOption.value ?? DEFAULT_OPTION_VALUE;
          onChange(next === DEFAULT_OPTION_VALUE ? null : next);
        }}
      />
      <Button
        iconName="refresh"
        variant="icon"
        ariaLabel={refreshAriaLabel}
        disabled={disabled}
        loading={keys.isFetching}
        onClick={() => void keys.refetch()}
      />
      {offersNewKey && (
        <Link external externalIconAriaLabel="Opens in a new tab" href={kmsPaths.customerKeys}>
          Add new key
        </Link>
      )}
      <Box variant="small" color="text-body-secondary">
        Last updated {formatLastUpdated(keys.dataUpdatedAt)}
      </Box>
    </SpaceBetween>
  );
}
