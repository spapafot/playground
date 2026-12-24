import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { KmsKeyField } from '../../../../components/KmsKeyField';
import { S3LocationField } from '../../../../components/S3LocationField';
import { ChangedSettingAlert } from '../../components/ChangedSettingAlert';
import { EditConfigurationPage } from '../../components/EditConfigurationPage';
import { SettingForm } from '../../components/SettingForm';
import { CONFIGURATION_NAME_CONSTRAINT } from '../../s3-configuration-names';
import { s3Paths } from '../../s3-paths';
import { useBucketLocation } from '../../use-bucket-location';
import { useSaveLoadedSetting } from '../../use-save-bucket-setting';
import { managementApi, useBucketManagement } from '../management-api';
import type {
  InventoryConfiguration,
  InventoryFormat,
  InventoryFrequency,
} from '../management-types';
import {
  getInventoryErrors,
  type InventoryDraft,
  type InventoryEncryption,
  type InventoryErrors,
  OPTIONAL_FIELD_GROUPS,
  toInventoryConfiguration,
  toInventoryDraft,
} from './inventory-draft';

const CURRENT_VERSION = 'current';
const ALL_VERSIONS = 'all';
const ENABLE_VALUE = 'enable';
const DISABLE_VALUE = 'disable';
const FIELD_COLUMNS = 2;

const FORMAT_OPTIONS: { value: InventoryFormat; label: string; description: string }[] = [
  {
    value: 'CSV',
    label: 'CSV',
    description:
      'Recommended if you want to use this inventory with Batch Operations or analyze it in ' +
      'another tool, such as Microsoft Excel.',
  },
  {
    value: 'ORC',
    label: 'Apache ORC',
    description: 'Recommended if you want to query this inventory with Amazon Athena.',
  },
  {
    value: 'Parquet',
    label: 'Apache Parquet',
    description: 'Recommended if you want to query this inventory with Amazon Athena.',
  },
];

interface InventorySectionProps {
  draft: InventoryDraft;
  onChange: (change: Partial<InventoryDraft>) => void;
  /** Undefined until the form was submitted once. */
  errors: InventoryErrors | undefined;
}

function ScopeSection({
  draft,
  onChange,
  errors,
  isNew,
}: InventorySectionProps & { isNew: boolean }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Inventory configuration</Header>}>
        <FormField
          label="Inventory configuration name"
          constraintText={CONFIGURATION_NAME_CONSTRAINT}
          errorText={errors?.name}
        >
          <Input
            value={draft.name}
            disabled={!isNew}
            placeholder="Enter configuration name"
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
      </Container>
      <Container header={<Header variant="h2">Inventory scope</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Prefix - optional"
            description={
              'Add a filter to limit the scope of this inventory configuration to a single prefix.'
            }
          >
            <Input
              value={draft.prefix}
              placeholder="Enter prefix"
              onChange={({ detail }) => onChange({ prefix: detail.value })}
            />
          </FormField>
          <FormField label="Object versions">
            <RadioGroup
              value={draft.includesAllVersions ? ALL_VERSIONS : CURRENT_VERSION}
              items={[
                { value: CURRENT_VERSION, label: 'Current version only' },
                { value: ALL_VERSIONS, label: 'Include all versions' },
              ]}
              onChange={({ detail }) =>
                onChange({ includesAllVersions: detail.value === ALL_VERSIONS })
              }
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}

function ReportSection({ draft, onChange, errors }: InventorySectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={
            'Specify the details for the inventory report, including the destination bucket. The ' +
            'emulator keeps the configuration but delivers no reports.'
          }
        >
          Report details
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Destination"
          description="Specify a bucket in this Region, with a prefix if you want one."
          constraintText="Format: s3://bucket/prefix"
          errorText={errors?.destination}
          stretch
        >
          <S3LocationField
            serviceId="s3"
            value={draft.destination}
            onChange={(destination) => onChange({ destination })}
            ariaLabel="Destination"
          />
        </FormField>
        <FormField
          label="Frequency"
          description="Choose how frequently the report will be generated."
        >
          <RadioGroup
            value={draft.frequency}
            items={[
              { value: 'Daily', label: 'Daily' },
              { value: 'Weekly', label: 'Weekly', description: 'Delivered on Sundays.' },
            ]}
            onChange={({ detail }) => onChange({ frequency: detail.value as InventoryFrequency })}
          />
        </FormField>
        <FormField label="Output format">
          <RadioGroup
            value={draft.format}
            items={FORMAT_OPTIONS}
            onChange={({ detail }) => onChange({ format: detail.value as InventoryFormat })}
          />
        </FormField>
        <FormField label="Status">
          <RadioGroup
            value={draft.enabled ? ENABLE_VALUE : DISABLE_VALUE}
            items={[
              { value: DISABLE_VALUE, label: 'Disable' },
              { value: ENABLE_VALUE, label: 'Enable' },
            ]}
            onChange={({ detail }) => onChange({ enabled: detail.value === ENABLE_VALUE })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

function ReportEncryptionSection({ draft, onChange, errors }: InventorySectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" description="Server-side encryption protects data at rest.">
          Inventory report encryption
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Server-side encryption">
          <RadioGroup
            value={draft.encryption}
            items={[
              {
                value: 'none',
                label: "Don't specify an encryption key",
                description:
                  'The bucket settings for default encryption are used to encrypt the report.',
              },
              { value: 'SSE-S3', label: 'Amazon S3 managed keys (SSE-S3)' },
              { value: 'SSE-KMS', label: 'AWS Key Management Service keys (SSE-KMS)' },
            ]}
            onChange={({ detail }) => onChange({ encryption: detail.value as InventoryEncryption })}
          />
        </FormField>
        {draft.encryption === 'SSE-KMS' && (
          <KmsKeyField
            value={draft.kmsKeyArn}
            errorText={errors?.kmsKeyArn}
            onChange={(kmsKeyArn) => onChange({ kmsKeyArn })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

function OptionalFieldsSection({ draft, onChange }: InventorySectionProps) {
  function toggle(fieldId: string, isChecked: boolean): void {
    const others = draft.optionalFields.filter((id) => id !== fieldId);
    onChange({ optionalFields: isChecked ? [...others, fieldId] : others });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Select the fields the report has besides the bucket and the object key."
        >
          Additional metadata fields - optional
        </Header>
      }
    >
      <ColumnLayout columns={FIELD_COLUMNS}>
        {OPTIONAL_FIELD_GROUPS.map((group) => (
          <FormField key={group.label} label={group.label}>
            <SpaceBetween size="xs">
              {group.fields.map((field) => (
                <Checkbox
                  key={field.id}
                  checked={draft.optionalFields.includes(field.id)}
                  onChange={({ detail }) => toggle(field.id, detail.checked)}
                >
                  {field.label}
                </Checkbox>
              ))}
            </SpaceBetween>
          </FormField>
        ))}
      </ColumnLayout>
    </Container>
  );
}

interface InventoryFormProps {
  configuration: InventoryConfiguration | undefined;
  existingNames: string[];
  reload: () => Promise<InventoryConfiguration | null | undefined>;
}

function InventoryForm({ configuration, existingNames, reload }: InventoryFormProps) {
  const { bucketName } = useBucketLocation();
  const [draft, setDraft] = useState(() => toInventoryDraft(configuration));
  const [showErrors, setShowErrors] = useState(false);
  const isNew = configuration === undefined;
  const returnPath = s3Paths.bucketTab(bucketName, 'management');
  const { save, isSaving, errorText, loaded, hasChanged } = useSaveLoadedSetting<
    InventoryConfiguration,
    InventoryConfiguration | null
  >({
    bucketName,
    openedWith: configuration ?? null,
    openedInput: configuration && toInventoryConfiguration(toInventoryDraft(configuration)),
    reload,
    save: (input, current) => managementApi.putInventoryConfiguration(bucketName, input, current),
    successText: `Successfully ${isNew ? 'created' : 'edited'} inventory configuration "${draft.name.trim()}".`,
    returnPath,
  });
  // The name of an existing configuration is fixed, so only a new one can collide
  const errors = getInventoryErrors(draft, isNew ? existingNames : []);
  const sectionProps = {
    draft,
    onChange: (change: Partial<InventoryDraft>) => setDraft({ ...draft, ...change }),
    errors: showErrors ? errors : undefined,
  };

  function submit(): void {
    setShowErrors(true);
    const isValid = Object.values(errors).every((error) => error === undefined);
    if (isValid) save(toInventoryConfiguration(draft));
  }

  return (
    <SettingForm
      cancelPath={returnPath}
      submitLabel={isNew ? 'Create' : undefined}
      isSaving={isSaving}
      errorText={errorText}
      notice={
        hasChanged && (
          <ChangedSettingAlert setting="The inventory configuration" isDeleted={loaded === null} />
        )
      }
      onSave={submit}
    >
      <ScopeSection {...sectionProps} isNew={isNew} />
      <ReportSection {...sectionProps} />
      <ReportEncryptionSection {...sectionProps} />
      <OptionalFieldsSection {...sectionProps} />
    </SettingForm>
  );
}

export function InventoryConfigurationPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditConfigurationPage
      itemLabel="inventory configuration"
      infoTopic="Inventory configurations"
      query={useBucketManagement(bucketName)}
      resourceLabel="inventory configurations"
      selectSection={({ inventory }) => inventory}
      getName={(item) => item.name}
      tabId="management"
    >
      {(item, existing, reload) => (
        <InventoryForm
          configuration={item}
          existingNames={existing.map(({ name }) => name)}
          reload={reload}
        />
      )}
    </EditConfigurationPage>
  );
}
