import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { EditSettingPage } from '../components/EditSettingPage';
import { SettingForm } from '../components/SettingForm';
import { s3Paths } from '../s3-paths';
import { useBucketPermissions } from '../s3-queries';
import type { PublicAccessBlock } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveBucketSetting } from '../use-save-bucket-setting';
import { permissionsApi } from './permissions-api';
import { PublicAccessFields } from './PublicAccessFields';
import { PUBLIC_ACCESS_DESCRIPTION } from './permission-descriptions';
import { BLOCK_NOTHING } from './public-access-settings';

const PAGE_TITLE = 'Edit Block public access (bucket settings)';

function PublicAccessForm({
  bucketName,
  current,
}: {
  bucketName: string;
  current: PublicAccessBlock;
}) {
  const [settings, setSettings] = useState(current);
  const [isConfirming, setIsConfirming] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'permissions');
  const { save, isSaving, errorText } = useSaveBucketSetting<PublicAccessBlock>({
    bucketName,
    save: (input) => permissionsApi.putPublicAccessBlock(bucketName, input),
    successText: 'Successfully edited Block Public Access settings for this bucket.',
    returnPath,
  });

  return (
    <>
      <SettingForm
        cancelPath={returnPath}
        isSaving={isSaving}
        errorText={errorText}
        onSave={() => setIsConfirming(true)}
      >
        <Container
          header={
            <Header variant="h2" description={PUBLIC_ACCESS_DESCRIPTION}>
              Block public access (bucket settings)
            </Header>
          }
        >
          <PublicAccessFields value={settings} onChange={setSettings} />
        </Container>
      </SettingForm>
      <TypedConfirmationModal
        visible={isConfirming}
        title={PAGE_TITLE}
        confirmationText="confirm"
        fieldLabel="To confirm the settings, enter confirm in the field."
        confirmLabel="Confirm"
        onConfirm={() => {
          setIsConfirming(false);
          save(settings);
        }}
        onDismiss={() => setIsConfirming(false)}
      >
        Updating the Block Public Access settings for this bucket will affect this bucket and all
        objects within. This may result in some objects becoming public.
      </TypedConfirmationModal>
    </>
  );
}

export function EditPublicAccessPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title={PAGE_TITLE}
      infoTopic="Block Public Access"
      query={useBucketPermissions(bucketName)}
      resourceLabel="bucket permissions"
      selectSection={(permissions) => permissions.publicAccessBlock}
    >
      {(settings) => (
        <PublicAccessForm bucketName={bucketName} current={settings ?? BLOCK_NOTHING} />
      )}
    </EditSettingPage>
  );
}
