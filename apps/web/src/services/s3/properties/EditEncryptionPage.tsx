import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { changedFields } from '../../../utils/changed-fields';
import { EditSettingPage } from '../components/EditSettingPage';
import { SettingForm } from '../components/SettingForm';
import { BlockedEncryptionField } from '../encryption/BlockedEncryptionField';
import {
  getKmsKeyError,
  toEncryptionDraft,
  toEncryptionSettings,
} from '../encryption/encryption-draft';
import { EncryptionFields } from '../encryption/EncryptionFields';
import { s3Paths } from '../s3-paths';
import { useBucketProperties } from '../s3-queries';
import type { BucketEncryption } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveBucketSetting } from '../use-save-bucket-setting';
import { propertiesApi } from './properties-api';
import { DEFAULT_ENCRYPTION_DESCRIPTION } from './property-descriptions';

interface EncryptionFormProps {
  bucketName: string;
  current: BucketEncryption | null;
}

/** The settings to send. The type and its key belong together, so a change sends both. */
function toChanges(
  current: BucketEncryption | null,
  edited: BucketEncryption,
): Partial<BucketEncryption> {
  if (!current) return edited;
  const opened = {
    ...toEncryptionSettings(toEncryptionDraft(current)),
    isSseCBlocked: current.isSseCBlocked,
  };
  const changes = changedFields(opened, edited);
  const { type, kmsKeyId } = edited;
  return 'type' in changes || 'kmsKeyId' in changes ? { ...changes, type, kmsKeyId } : changes;
}

function EncryptionForm({ bucketName, current }: EncryptionFormProps) {
  const [draft, setDraft] = useState(() => toEncryptionDraft(current));
  const [isSseCBlocked, setIsSseCBlocked] = useState(current?.isSseCBlocked ?? true);
  const [showErrors, setShowErrors] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'properties');
  const { save, isSaving, errorText } = useSaveBucketSetting<Partial<BucketEncryption>>({
    bucketName,
    openedInput: {},
    save: (changes) => propertiesApi.changeEncryption(bucketName, changes),
    successText: 'Successfully edited default encryption.',
    returnPath,
  });

  function submit(): void {
    setShowErrors(true);
    if (getKmsKeyError(draft)) return;
    save(toChanges(current, { ...toEncryptionSettings(draft), isSseCBlocked }));
  }

  return (
    <SettingForm cancelPath={returnPath} isSaving={isSaving} errorText={errorText} onSave={submit}>
      <Container
        header={
          <Header variant="h2" description={DEFAULT_ENCRYPTION_DESCRIPTION}>
            Default encryption
          </Header>
        }
      >
        <SpaceBetween size="l">
          <EncryptionFields value={draft} onChange={setDraft} showErrors={showErrors} />
          <BlockedEncryptionField isSseCBlocked={isSseCBlocked} onChange={setIsSseCBlocked} />
        </SpaceBetween>
      </Container>
    </SettingForm>
  );
}

export function EditEncryptionPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title="Edit default encryption"
      infoTopic="Default encryption"
      query={useBucketProperties(bucketName)}
      resourceLabel="bucket properties"
      selectSection={(properties) => properties.encryption}
    >
      {(encryption) => <EncryptionForm bucketName={bucketName} current={encryption} />}
    </EditSettingPage>
  );
}
