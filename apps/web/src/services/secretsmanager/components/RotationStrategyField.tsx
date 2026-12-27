import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import type { RotationDraft, RotationStrategy } from '../rotation-form';
import { secretNameFromArn } from '../secretsmanager-format';
import { useSecrets } from '../secretsmanager-queries';

interface RotationStrategyFieldProps {
  draft: RotationDraft;
  /** The secret that rotates, which cannot rotate itself this way. Not stored yet in the wizard. */
  secretArn?: string;
  /** What the save does to the value of the secret. */
  note?: string;
  disabled: boolean;
  errorText?: string;
  onChange: (changes: Partial<RotationDraft>) => void;
}

export function RotationStrategyField({
  draft,
  secretArn,
  note,
  disabled,
  errorText,
  onChange,
}: RotationStrategyFieldProps) {
  return (
    <SpaceBetween size="m">
      <FormField
        label="Rotation strategy"
        info={<InfoLink topic="Rotation strategy" />}
        description="The rotation function has to support the strategy that you choose."
        constraintText={note}
        stretch
      >
        <RadioGroup
          value={draft.strategy}
          onChange={({ detail }) => onChange({ strategy: detail.value as RotationStrategy })}
          items={[
            {
              value: 'single',
              label: 'Single user',
              description: 'Changes the password of the user in this secret.',
              disabled,
            },
            {
              value: 'alternating',
              label: 'Alternating users',
              description: 'Switches between two users, so that one of them always works.',
              disabled,
            },
          ]}
        />
      </FormField>
      {draft.strategy === 'alternating' && (
        <AdminSecretField
          value={draft.adminSecretArn}
          secretArn={secretArn}
          disabled={disabled}
          errorText={errorText}
          onChange={(adminSecretArn) => onChange({ adminSecretArn })}
        />
      )}
    </SpaceBetween>
  );
}

interface AdminSecretFieldProps {
  value: string;
  secretArn?: string;
  disabled: boolean;
  errorText?: string;
  onChange: (adminSecretArn: string) => void;
}

function AdminSecretField({
  value,
  secretArn,
  disabled,
  errorText,
  onChange,
}: AdminSecretFieldProps) {
  const secrets = useSecrets(false);
  const options: SelectProps.Option[] = (secrets.data ?? [])
    .filter((secret) => secret.arn !== secretArn)
    .map((secret) => ({ value: secret.arn, label: secret.name }));
  // A secret that is gone (or not loaded yet) still shows what is set
  const selectedOption = value
    ? (options.find((option) => option.value === value) ?? {
        value,
        label: secretNameFromArn(value),
      })
    : null;

  return (
    <FormField
      label="Secret that performs rotation"
      description="Choose the secret of a database user that can create users and change passwords."
      errorText={errorText}
    >
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <Select
          selectedOption={selectedOption}
          options={options}
          placeholder="Choose a secret"
          ariaLabel="Secret that performs rotation"
          filteringType="auto"
          filteringPlaceholder="Find secrets"
          disabled={disabled}
          statusType={secrets.isPending ? 'loading' : secrets.error ? 'error' : 'finished'}
          loadingText="Loading secrets"
          errorText={secrets.error ? `Failed to load secrets: ${secrets.error.message}` : undefined}
          recoveryText="Retry"
          empty="No other secrets"
          onLoadItems={() => {
            if (secrets.error) void secrets.refetch();
          }}
          onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
        />
        <Button
          iconName="refresh"
          variant="icon"
          ariaLabel="Refresh secrets"
          disabled={disabled}
          loading={secrets.isFetching}
          onClick={() => void secrets.refetch()}
        />
      </SpaceBetween>
    </FormField>
  );
}
