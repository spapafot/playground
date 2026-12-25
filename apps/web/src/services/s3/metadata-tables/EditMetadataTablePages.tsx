import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';

import { NotFoundState } from '../../../components/NotFoundState';
import { EditSettingPage } from '../components/EditSettingPage';
import { SettingForm } from '../components/SettingForm';
import { s3Paths } from '../s3-paths';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveBucketSetting } from '../use-save-bucket-setting';
import { InventoryTableFields } from './InventoryTableFields';
import { INVENTORY_DESCRIPTION, JOURNAL_DESCRIPTION } from './metadata-descriptions';
import {
  type InventoryTableInput,
  type MetadataConfiguration,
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

function MissingConfiguration({ bucketName }: { bucketName: string }) {
  return (
    <NotFoundState
      title="Metadata configuration not found"
      message="The bucket has no metadata configuration."
      backText="Back to the bucket"
      backHref={s3Paths.bucketTab(bucketName, 'metadata')}
    />
  );
}

function JournalTableForm({ configuration }: { configuration: MetadataConfiguration }) {
  const { bucketName } = useBucketLocation();
  const [expiration, setExpiration] = useState(() =>
    toRecordExpirationDraft(configuration.journalTable.recordExpirationDays),
  );
  const [showErrors, setShowErrors] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'metadata');
  const { save, isSaving, errorText } = useSaveBucketSetting<number | null>({
    bucketName,
    save: (days) => metadataTablesApi.putJournalTable(bucketName, days),
    successText: 'Successfully edited journal table.',
    returnPath,
    openedInput: configuration.journalTable.recordExpirationDays,
  });

  function submit(): void {
    setShowErrors(true);
    if (!getRecordExpirationError(expiration)) save(toRecordExpirationDays(expiration));
  }

  return (
    <SettingForm cancelPath={returnPath} isSaving={isSaving} errorText={errorText} onSave={submit}>
      <Container
        header={
          <Header variant="h2" description={JOURNAL_DESCRIPTION}>
            Journal table
          </Header>
        }
      >
        <RecordExpirationFields
          value={expiration}
          onChange={setExpiration}
          showErrors={showErrors}
        />
      </Container>
    </SettingForm>
  );
}

function InventoryTableForm({ configuration }: { configuration: MetadataConfiguration }) {
  const { bucketName } = useBucketLocation();
  const wasEnabled = configuration.inventoryTable !== null;
  const [isEnabled, setIsEnabled] = useState(wasEnabled);
  const [encryption, setEncryption] = useState(DEFAULT_TABLE_ENCRYPTION);
  const [showErrors, setShowErrors] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'metadata');
  const { save, isSaving, errorText } = useSaveBucketSetting<InventoryTableInput>({
    bucketName,
    save: (input) => metadataTablesApi.putInventoryTable(bucketName, input),
    successText: 'Successfully edited live inventory table.',
    returnPath,
    openedInput: { enabled: wasEnabled, encryption: null },
  });
  const creates = isEnabled && !wasEnabled;

  function submit(): void {
    setShowErrors(true);
    if (creates && getTableEncryptionError(encryption)) return;
    save({ enabled: isEnabled, encryption: creates ? toTableEncryption(encryption) : null });
  }

  return (
    <SettingForm cancelPath={returnPath} isSaving={isSaving} errorText={errorText} onSave={submit}>
      <Container
        header={
          <Header variant="h2" description={INVENTORY_DESCRIPTION}>
            Live inventory table
          </Header>
        }
      >
        <InventoryTableFields
          isEnabled={isEnabled}
          onEnabledChange={setIsEnabled}
          encryption={encryption}
          onEncryptionChange={setEncryption}
          canSetEncryption={!wasEnabled}
          showErrors={showErrors}
        />
      </Container>
    </SettingForm>
  );
}

export function EditJournalTablePage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title="Edit journal table"
      infoTopic="Journal tables"
      query={useMetadataConfiguration(bucketName)}
      resourceLabel="metadata configuration"
      selectSection={(section) => section}
    >
      {(configuration) =>
        configuration ? (
          <JournalTableForm configuration={configuration} />
        ) : (
          <MissingConfiguration bucketName={bucketName} />
        )
      }
    </EditSettingPage>
  );
}

export function EditInventoryTablePage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title="Edit live inventory table"
      infoTopic="Live inventory tables"
      query={useMetadataConfiguration(bucketName)}
      resourceLabel="metadata configuration"
      selectSection={(section) => section}
    >
      {(configuration) =>
        configuration ? (
          <InventoryTableForm configuration={configuration} />
        ) : (
          <MissingConfiguration bucketName={bucketName} />
        )
      }
    </EditSettingPage>
  );
}
