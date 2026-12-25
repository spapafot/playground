import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';

import { EditSettingPage } from '../components/EditSettingPage';
import { SettingForm } from '../components/SettingForm';
import { s3Paths } from '../s3-paths';
import { useBucketPermissions } from '../s3-queries';
import type { ObjectOwnership } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveBucketSetting } from '../use-save-bucket-setting';
import { ACLS_DISABLED_OWNERSHIP, areAclsEnabled } from './object-ownership';
import { ObjectOwnershipFields } from './ObjectOwnershipFields';
import { OWNERSHIP_DESCRIPTION } from './permission-descriptions';
import { permissionsApi } from './permissions-api';

interface ObjectOwnershipFormProps {
  bucketName: string;
  current: ObjectOwnership;
}

function ObjectOwnershipForm({ bucketName, current }: ObjectOwnershipFormProps) {
  const [ownership, setOwnership] = useState(current);
  const [isAcknowledged, setIsAcknowledged] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'permissions');
  const { save, isSaving, errorText } = useSaveBucketSetting<ObjectOwnership>({
    bucketName,
    save: (input) => permissionsApi.putOwnership(bucketName, input),
    successText: 'Successfully edited Object Ownership.',
    returnPath,
    openedInput: current,
  });
  const needsAcknowledgement = areAclsEnabled(ownership) && !areAclsEnabled(current);

  return (
    <SettingForm
      cancelPath={returnPath}
      isSaving={isSaving}
      isSaveDisabled={needsAcknowledgement && !isAcknowledged}
      errorText={errorText}
      onSave={() => save(ownership)}
    >
      <Container
        header={
          <Header variant="h2" description={OWNERSHIP_DESCRIPTION}>
            Object Ownership
          </Header>
        }
      >
        <ObjectOwnershipFields
          value={ownership}
          onChange={setOwnership}
          acknowledgement={
            needsAcknowledgement
              ? { isChecked: isAcknowledged, onChange: setIsAcknowledged }
              : undefined
          }
        />
      </Container>
    </SettingForm>
  );
}

export function EditObjectOwnershipPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title="Edit Object Ownership"
      infoTopic="Object Ownership"
      query={useBucketPermissions(bucketName)}
      resourceLabel="bucket permissions"
      selectSection={(permissions) => permissions.ownership}
    >
      {(ownership) => (
        <ObjectOwnershipForm
          bucketName={bucketName}
          current={ownership ?? ACLS_DISABLED_OWNERSHIP}
        />
      )}
    </EditSettingPage>
  );
}
