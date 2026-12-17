import Autosuggest from '@cloudscape-design/components/autosuggest';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQuery } from '@tanstack/react-query';

import { kmsPaths } from '../services/kms/kms-paths';
import { kmsKeyOptionLabel, kmsKeyOptionsQueryKey, listKmsKeyOptions } from './kms-key-options';

const ALIAS_PREFIX = 'alias/';

export interface KmsKeyFieldProps {
  /** A key ARN, key ID or alias. Empty means no key was chosen. */
  value: string;
  onChange: (value: string) => void;
  /** The service's AWS managed key, for example "aws/sns", offered first with its "alias/" name. */
  awsManagedKey?: string;
  errorText?: string;
  label?: string;
  description?: string;
  disabled?: boolean;
}

/**
 * The console's "AWS KMS key" field for other services' forms: the enabled symmetric customer
 * managed keys, a typed ARN or alias, and "Create an AWS KMS key", which opens the KMS console in
 * a new tab so the form keeps what was entered.
 */
export function KmsKeyField({
  value,
  onChange,
  awsManagedKey,
  errorText,
  label = 'AWS KMS key',
  description = 'Choose a key or enter its ARN or alias.',
  disabled = false,
}: KmsKeyFieldProps) {
  const keys = useQuery({
    queryKey: kmsKeyOptionsQueryKey,
    queryFn: listKmsKeyOptions,
    retry: false,
  });
  const managedOptions = awsManagedKey
    ? [{ value: `${ALIAS_PREFIX}${awsManagedKey}`, label: `(Default) ${awsManagedKey}` }]
    : [];
  const customerOptions = (keys.data ?? []).map((key) => ({
    value: key.arn,
    label: kmsKeyOptionLabel(key),
    description: key.arn,
  }));

  return (
    <FormField
      label={label}
      description={description}
      errorText={errorText}
      constraintText={
        keys.isError
          ? `AWS KMS keys couldn't be loaded: ${keys.error.message} Enter the key instead.`
          : undefined
      }
      secondaryControl={
        <SpaceBetween direction="horizontal" size="xs">
          <Button
            iconName="refresh"
            formAction="none"
            ariaLabel="Refresh AWS KMS keys"
            loading={keys.isFetching}
            disabled={disabled}
            onClick={() => void keys.refetch()}
          />
          <Button
            href={kmsPaths.createKey}
            target="_blank"
            iconName="external"
            iconAlign="right"
            disabled={disabled}
          >
            Create an AWS KMS key
          </Button>
        </SpaceBetween>
      }
    >
      <Autosuggest
        value={value}
        options={[...managedOptions, ...customerOptions]}
        statusType={keys.isPending ? 'loading' : keys.isError ? 'error' : 'finished'}
        loadingText="Loading keys"
        errorText="Keys couldn't be loaded"
        empty="No keys found"
        enteredTextLabel={(text) => `Use: "${text}"`}
        placeholder="Choose an AWS KMS key or enter an ARN"
        ariaLabel={label}
        filteringType="auto"
        disabled={disabled}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
