import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { EditSettingPage } from '../components/EditSettingPage';
import { SettingForm } from '../components/SettingForm';
import { s3Paths } from '../s3-paths';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveBucketSetting } from '../use-save-bucket-setting';
import { InventoryTableFields } from './InventoryTableFields';
import {
  INVENTORY_DESCRIPTION,
  JOURNAL_DESCRIPTION,
  METADATA_DESCRIPTION,
} from './metadata-descriptions';
import {
  type CreateMetadataTablesInput,
  metadataTablesApi,
  useMetadataConfiguration,
} from './metadata-tables-api';
import {
  getRecordExpirationError,
  toRecordExpirationDays,
  toRecordExpirationDraft,
} from './record-expiration-draft';
import { RecordExpirationFields } from './RecordExpirationFields';
import {
  DEFAULT_TABLE_ENCRYPTION,
  getTableEncryptionError,
  toTableEncryption,
} from './table-encryption-draft';
import { TableEncryptionFields } from './TableEncryptionFields';

function CreateMetadataTablesForm() {
  const { bucketName } = useBucketLocation();
  const [expiration, setExpiration] = useState(() => toRecordExpirationDraft(null));
  const [journalEncryption, setJournalEncryption] = useState(DEFAULT_TABLE_ENCRYPTION);
  const [hasInventory, setHasInventory] = useState(true);
  const [inventoryEncryption, setInventoryEncryption] = useState(DEFAULT_TABLE_ENCRYPTION);
  const [showErrors, setShowErrors] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'metadata');
  const { save, isSaving, errorText } = useSaveBucketSetting<CreateMetadataTablesInput>({
    bucketName,
    save: (input) => metadataTablesApi.create(bucketName, input),
    successText: 'Successfully created metadata configuration.',
    returnPath,
  });

  function submit(): void {
    setShowErrors(true);
    const isInvalid =
      getRecordExpirationError(expiration) ??
      getTableEncryptionError(journalEncryption) ??
      (hasInventory ? getTableEncryptionError(inventoryEncryption) : undefined);
    if (isInvalid) return;
    save({
      journalTable: {
        recordExpirationDays: toRecordExpirationDays(expiration),
        encryption: toTableEncryption(journalEncryption),
      },
      inventoryTable: {
        enabled: hasInventory,
        encryption: hasInventory ? toTableEncryption(inventoryEncryption) : null,
      },
    });
  }

  return (
    <SettingForm
      cancelPath={returnPath}
      submitLabel="Create metadata configuration"
      isSaving={isSaving}
      errorText={errorText}
      onSave={submit}
    >
      <Container
        header={
          <Header variant="h2" description={JOURNAL_DESCRIPTION}>
            Journal table
          </Header>
        }
      >
        <SpaceBetween size="l">
          <RecordExpirationFields
            value={expiration}
            onChange={setExpiration}
            showErrors={showErrors}
          />
          <TableEncryptionFields
            value={journalEncryption}
            onChange={setJournalEncryption}
            showErrors={showErrors}
          />
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header variant="h2" description={INVENTORY_DESCRIPTION}>
            Live inventory table
          </Header>
        }
      >
        <InventoryTableFields
          isEnabled={hasInventory}
          onEnabledChange={setHasInventory}
          encryption={inventoryEncryption}
          onEncryptionChange={setInventoryEncryption}
          canSetEncryption
          showErrors={showErrors}
        />
      </Container>
    </SettingForm>
  );
}

export function CreateMetadataTablesPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title="Create metadata configuration"
      infoTopic="S3 Metadata"
      description={METADATA_DESCRIPTION}
      query={useMetadataConfiguration(bucketName)}
      resourceLabel="metadata configuration"
      selectSection={(section) => section}
    >
      {() => <CreateMetadataTablesForm />}
    </EditSettingPage>
  );
}
