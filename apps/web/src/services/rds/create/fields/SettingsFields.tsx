import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../../components/InfoLink';
import { lookupStatusProps } from '../../../ec2/components/network-select-status';
import { isAuroraEngine } from '../../rds-format';
import { kmsKeyOptions } from '../create-format';
import { useKmsKeyOptions } from '../create-queries';
import type { CredentialsManagement } from '../database-form';
import type { FieldProps, ResourceKind } from './field-props';

interface IdentifierFieldProps extends FieldProps {
  kind: ResourceKind;
  label?: string;
  description?: string;
  disabled?: boolean;
}

export function IdentifierField({
  form,
  update,
  errors,
  kind,
  label,
  description,
  disabled,
}: IdentifierFieldProps) {
  const noun = kind === 'instance' ? 'DB instance' : 'DB cluster';
  const example = kind === 'instance' ? 'mydbinstance' : 'mydbcluster';
  return (
    <FormField
      label={label ?? `${noun} identifier`}
      controlId="rds-identifier"
      info={<InfoLink topic={`${noun} identifier`} />}
      description={
        description ??
        `Type a name for your ${noun}. The name must be unique across all ${noun}s owned by your AWS account in the current AWS Region.`
      }
      constraintText={`The ${noun} identifier is case-insensitive, but is stored as all lowercase (as in "${example}"). Constraints: 1 to 63 alphanumeric characters or hyphens. First character must be a letter. Can't contain two consecutive hyphens. Can't end with a hyphen.`}
      errorText={errors.identifier}
    >
      <Input
        controlId="rds-identifier"
        value={form.identifier}
        disabled={disabled}
        invalid={Boolean(errors.identifier)}
        onChange={({ detail }) => update({ identifier: detail.value })}
      />
    </FormField>
  );
}

export function MasterUsernameField({ form, update, errors }: FieldProps) {
  return (
    <FormField
      label="Master username"
      controlId="rds-master-username"
      info={<InfoLink topic="Master username" />}
      description="Type a login ID for the master user of your DB instance."
      constraintText="1 to 16 alphanumeric characters. The first character must be a letter."
      errorText={errors.masterUsername}
    >
      <Input
        controlId="rds-master-username"
        value={form.masterUsername}
        invalid={Boolean(errors.masterUsername)}
        onChange={({ detail }) => update({ masterUsername: detail.value })}
      />
    </FormField>
  );
}

interface KmsKeySelectProps {
  value: string;
  onChange: (value: string) => void;
  defaultAlias: 'aws/rds' | 'aws/secretsmanager';
  controlId: string;
  invalid?: boolean;
  disabled?: boolean;
}

/** A KMS key picker whose first option is the AWS managed key the field defaults to. */
export function KmsKeySelect({
  value,
  onChange,
  defaultAlias,
  controlId,
  invalid,
  disabled,
}: KmsKeySelectProps) {
  const keys = useKmsKeyOptions();
  const options = kmsKeyOptions(keys.data ?? [], defaultAlias);
  return (
    <Select
      controlId={controlId}
      options={options}
      disabled={disabled}
      invalid={invalid}
      filteringType="auto"
      selectedOption={options.find((option) => option.value === value) ?? options[0] ?? null}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      {...lookupStatusProps(keys, 'Loading KMS keys')}
    />
  );
}

interface CredentialsFieldsProps extends FieldProps {
  /** Modify: the password is changed only when asked, and a managed secret stays managed. */
  mode: 'create' | 'modify';
  /** The resource already keeps its password in Secrets Manager (Modify). */
  alreadyManaged?: boolean;
}

function PasswordFields({ form, update, errors, mode }: CredentialsFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label={mode === 'create' ? 'Master password' : 'New master password'}
        controlId="rds-master-password"
        info={<InfoLink topic="Master password" />}
        constraintText={`Minimum constraints: At least 8 printable ASCII characters. Can't contain any of the following symbols: / ' " @`}
        errorText={errors.password}
      >
        <Input
          controlId="rds-master-password"
          type="password"
          value={form.password}
          invalid={Boolean(errors.password)}
          onChange={({ detail }) => update({ password: detail.value })}
        />
      </FormField>
      <FormField
        label={mode === 'create' ? 'Confirm master password' : 'Confirm new master password'}
        controlId="rds-confirm-password"
        errorText={errors.confirmPassword}
      >
        <Input
          controlId="rds-confirm-password"
          type="password"
          value={form.confirmPassword}
          invalid={Boolean(errors.confirmPassword)}
          onChange={({ detail }) => update({ confirmPassword: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

/** "Credentials management" with the managed secret's key or the master password fields. */
export function CredentialsFields(props: CredentialsFieldsProps) {
  const { form, update, mode, alreadyManaged = false } = props;
  const aurora = isAuroraEngine(form.engine);
  const showsPassword =
    form.credentials === 'self-managed' &&
    (mode === 'create' ? !form.autoGeneratePassword : form.changePassword);
  return (
    <SpaceBetween size="l">
      {!alreadyManaged && (
        <FormField
          label="Credentials management"
          info={aurora ? <InfoLink topic="Credentials management" /> : undefined}
          description="You can use AWS Secrets Manager or manage your master user credentials."
          stretch
        >
          <Tiles
            ariaLabel="Credentials management"
            value={form.credentials}
            items={[
              {
                value: 'secrets-manager',
                label: aurora
                  ? 'Managed in AWS Secrets Manager'
                  : 'Managed in AWS Secrets Manager - most secure',
                description:
                  'RDS generates a password for you and manages it throughout its lifecycle using AWS Secrets Manager.',
              },
              {
                value: 'self-managed',
                label: 'Self managed',
                description:
                  'Create your own password or have RDS create a password that you manage.',
              },
            ]}
            onChange={({ detail }) =>
              update({ credentials: detail.value as CredentialsManagement })
            }
          />
        </FormField>
      )}
      {form.credentials === 'secrets-manager' && !alreadyManaged && (
        <SpaceBetween size="l">
          <Alert type="info">
            If you manage the master user credentials in AWS Secrets Manager, additional charges
            apply. See AWS Secrets Manager pricing Additionally, some RDS features aren&apos;t
            supported. See limitations here.
          </Alert>
          <FormField
            label="Select the encryption key"
            controlId="rds-secret-kms-key"
            info={<InfoLink topic="Select the encryption key" />}
            description="You can encrypt using the KMS key that Secrets Manager creates or a customer managed KMS key that you create."
          >
            <KmsKeySelect
              controlId="rds-secret-kms-key"
              defaultAlias="aws/secretsmanager"
              value={form.secretKmsKeyId}
              onChange={(value) => update({ secretKmsKeyId: value })}
            />
          </FormField>
        </SpaceBetween>
      )}
      {form.credentials === 'self-managed' && mode === 'create' && (
        <Checkbox
          checked={form.autoGeneratePassword}
          description="Amazon RDS can generate a password for you, or you can specify your own password."
          onChange={({ detail }) => update({ autoGeneratePassword: detail.checked })}
        >
          Auto generate password
        </Checkbox>
      )}
      {form.credentials === 'self-managed' && mode === 'modify' && (
        <Checkbox
          checked={form.changePassword}
          onChange={({ detail }) =>
            update({ changePassword: detail.checked, password: '', confirmPassword: '' })
          }
        >
          Change the master password
        </Checkbox>
      )}
      {showsPassword && <PasswordFields {...props} />}
    </SpaceBetween>
  );
}

/** RDS: "Database authentication options" radios; Aurora: "Database authentication" checkbox. */
export function DatabaseAuthenticationField({ form, update }: FieldProps) {
  if (isAuroraEngine(form.engine)) {
    return (
      <FormField
        label="Database authentication"
        description="Manage your database user's credentials, Password authentication is always active for your database engine. You can turn on additional authentication methods for your database below."
      >
        <Checkbox
          checked={form.iamAuthentication}
          description="Authenticates using IAM database authentication."
          onChange={({ detail }) => update({ iamAuthentication: detail.checked })}
        >
          IAM database authentication
        </Checkbox>
      </FormField>
    );
  }
  return (
    <FormField
      label="Database authentication options"
      info={<InfoLink topic="Database authentication options" />}
    >
      <RadioGroup
        ariaLabel="Database authentication options"
        value={form.iamAuthentication ? 'iam' : 'password'}
        items={[
          {
            value: 'password',
            label: 'Password authentication',
            description: 'Authenticates using database passwords.',
          },
          {
            value: 'iam',
            label: 'Password and IAM database authentication',
            description:
              'Authenticates using the database password and user credentials through AWS IAM users and roles.',
          },
        ]}
        onChange={({ detail }) => update({ iamAuthentication: detail.value === 'iam' })}
      />
    </FormField>
  );
}
