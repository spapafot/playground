import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import { EncryptionKeySelect } from '../components/EncryptionKeySelect';
import { KeyValueEditor } from '../components/KeyValueEditor';
import { DatabaseSelectionTable } from './DatabaseSelectionTable';
import { PasswordField } from './PasswordField';
import {
  isDatabaseType,
  OTHER_DATABASE_ENGINES,
  type OtherDatabaseDraft,
  type OtherDatabaseEngine,
  SECRET_TYPE_OPTIONS,
  type SecretType,
  type SecretTypeErrors,
  type StoreSecretForm,
} from './store-secret-model';

const SECRET_TYPE_COLUMNS = 3;
const ENCRYPTION_KEY_DESCRIPTION =
  'You can encrypt using the KMS key that Secrets Manager creates or a customer managed KMS key that you create.';

interface SecretTypeStepProps {
  form: StoreSecretForm;
  /** Empty until the user tried to leave the step. */
  errors: SecretTypeErrors;
  showErrors: boolean;
  onChange: (changes: Partial<StoreSecretForm>) => void;
}

export function SecretTypeStep({ form, errors, showErrors, onChange }: SecretTypeStepProps) {
  const encryptionKey = (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Encryption key" />}
          description={ENCRYPTION_KEY_DESCRIPTION}
        >
          Encryption key
        </Header>
      }
    >
      <EncryptionKeySelect
        value={form.kmsKeyId}
        onChange={(kmsKeyId) => onChange({ kmsKeyId })}
        offersNewKey
      />
    </Container>
  );

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Secret type" />}>
            Secret type
          </Header>
        }
      >
        <Tiles
          columns={SECRET_TYPE_COLUMNS}
          value={form.secretType}
          ariaLabel="Secret type"
          items={SECRET_TYPE_OPTIONS.map((option) => ({ ...option }))}
          onChange={({ detail }) => onChange({ secretType: detail.value as SecretType })}
        />
      </Container>
      {isDatabaseType(form.secretType) ? (
        <SpaceBetween size="l">
          <CredentialsContainer form={form} errors={errors} onChange={onChange} />
          {encryptionKey}
          <DatabaseContainer form={form} errors={errors} onChange={onChange} />
        </SpaceBetween>
      ) : (
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Key/value pairs" />}>
                Key/value pairs
              </Header>
            }
          >
            <KeyValueEditor
              draft={form.value}
              showErrors={showErrors}
              onChange={(value) => onChange({ value })}
            />
          </Container>
          {encryptionKey}
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

interface DatabaseSectionProps {
  form: StoreSecretForm;
  errors: SecretTypeErrors;
  onChange: (changes: Partial<StoreSecretForm>) => void;
}

function CredentialsContainer({ form, errors, onChange }: DatabaseSectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Credentials" />}>
          Credentials
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="User name" errorText={errors.userName}>
          <Input
            value={form.userName}
            autoComplete={false}
            onChange={({ detail }) => onChange({ userName: detail.value })}
          />
        </FormField>
        <PasswordField
          value={form.password}
          errorText={errors.password}
          onChange={(password) => onChange({ password })}
        />
      </SpaceBetween>
    </Container>
  );
}

function DatabaseContainer({ form, errors, onChange }: DatabaseSectionProps) {
  // Redshift's "Data warehouse" table is left out: Playground has no Redshift (see the spec)
  if (form.secretType === 'redshift') return null;
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Database" />}>
          Database
        </Header>
      }
    >
      {form.secretType === 'rds' && (
        <DatabaseSelectionTable
          type="rds"
          selected={form.rdsInstance}
          onChange={(rdsInstance) => onChange({ rdsInstance })}
        />
      )}
      {form.secretType === 'docdb' && (
        <DatabaseSelectionTable
          type="docdb"
          selected={form.docdbCluster}
          onChange={(docdbCluster) => onChange({ docdbCluster })}
        />
      )}
      {form.secretType === 'other-database' && (
        <OtherDatabaseFields
          draft={form.otherDatabase}
          portError={errors.port}
          onChange={(changes) => onChange({ otherDatabase: { ...form.otherDatabase, ...changes } })}
        />
      )}
    </Container>
  );
}

interface OtherDatabaseFieldsProps {
  draft: OtherDatabaseDraft;
  portError?: string;
  onChange: (changes: Partial<OtherDatabaseDraft>) => void;
}

function OtherDatabaseFields({ draft, portError, onChange }: OtherDatabaseFieldsProps) {
  return (
    <SpaceBetween size="l">
      <RadioGroup
        value={draft.engine}
        ariaLabel="Database engine"
        items={OTHER_DATABASE_ENGINES.map((engine) => ({ ...engine }))}
        onChange={({ detail }) => onChange({ engine: detail.value as OtherDatabaseEngine })}
      />
      <FormField label="Server address">
        <Input
          value={draft.host}
          placeholder="127.0.0.1"
          onChange={({ detail }) => onChange({ host: detail.value })}
        />
      </FormField>
      <FormField label="Database name">
        <Input value={draft.dbName} onChange={({ detail }) => onChange({ dbName: detail.value })} />
      </FormField>
      <FormField label="Port" errorText={portError}>
        <Input
          type="number"
          inputMode="numeric"
          value={draft.port}
          onChange={({ detail }) => onChange({ port: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}
