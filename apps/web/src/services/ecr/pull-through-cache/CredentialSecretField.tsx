import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';

import { RouterLink } from '../../../components/RouterLink';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { secretsManagerPaths } from '../../secretsmanager/secretsmanager-paths';
import { useSecrets } from '../../secretsmanager/secretsmanager-queries';
import { SECRET_NAME_PREFIX, secretNameOf } from './cache-rule-model';

interface CredentialSecretFieldProps {
  secretArn: string | null;
  error: string | null;
  onChange: (secretArn: string | null) => void;
}

/** The secret with the user name and access token for an upstream registry. */
export function CredentialSecretField({ secretArn, error, onChange }: CredentialSecretFieldProps) {
  const secrets = useSecrets(false);
  const options = (secrets.data ?? [])
    .filter(({ name }) => name.startsWith(SECRET_NAME_PREFIX))
    .map(({ name, arn }) => ({ value: arn, label: name }));

  return (
    <FormField
      label="AWS secret"
      description={
        <>
          The secret holds the keys &quot;username&quot; and &quot;accessToken&quot;.{' '}
          <RouterLink href={secretsManagerPaths.storeSecret}>Store a new secret</RouterLink>
        </>
      }
      constraintText={`Only secrets whose name starts with ${SECRET_NAME_PREFIX} can be used.`}
      errorText={error ?? undefined}
    >
      <Select
        options={options}
        selectedOption={
          secretArn === null
            ? null
            : (options.find(({ value }) => value === secretArn) ?? {
                value: secretArn,
                label: secretNameOf(secretArn),
              })
        }
        placeholder="Choose a secret"
        filteringType="auto"
        empty="No secrets"
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? null)}
        {...lookupStatusProps(secrets, 'Loading secrets')}
      />
    </FormField>
  );
}
