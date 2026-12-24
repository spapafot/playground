import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';

import { getAccountGrantErrors, hasPublicGrant } from '../acl/acl-grants';
import { AclEditor } from '../acl/AclEditor';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { EditSettingPage } from '../components/EditSettingPage';
import { SettingForm } from '../components/SettingForm';
import { s3Paths } from '../s3-paths';
import { useBucketPermissions } from '../s3-queries';
import type { AccessControlList, AclGrant } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveLoadedSetting } from '../use-save-bucket-setting';
import { areAclsEnabled } from './object-ownership';
import { ACL_DESCRIPTION } from './permission-descriptions';
import { permissionsApi } from './permissions-api';

interface BucketAclFormProps {
  bucketName: string;
  current: AccessControlList;
  reload: () => Promise<AccessControlList | undefined>;
}

function BucketAclForm({ bucketName, current, reload }: BucketAclFormProps) {
  const [grants, setGrants] = useState(current.grants);
  const [isAcknowledged, setIsAcknowledged] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'permissions');
  const { save, isSaving, errorText, hasChanged } = useSaveLoadedSetting<
    AclGrant[],
    AccessControlList
  >({
    bucketName,
    openedWith: current,
    openedInput: current.grants,
    reload,
    save: (input, loaded) => permissionsApi.putAcl(bucketName, input, loaded),
    successText: 'Successfully edited access control list (ACL).',
    returnPath,
  });
  const accountErrors = getAccountGrantErrors(grants);

  function submit(): void {
    setIsSubmitted(true);
    if (accountErrors.every((error) => error === null)) save(grants);
  }

  return (
    <SettingForm
      cancelPath={returnPath}
      isSaving={isSaving}
      isSaveDisabled={hasPublicGrant(grants) && !isAcknowledged}
      errorText={errorText}
      notice={hasChanged && <ChangedSettingAlert setting="The access control list (ACL)" />}
      onSave={submit}
    >
      <Container
        header={
          <Header variant="h2" description={ACL_DESCRIPTION}>
            Access control list (ACL)
          </Header>
        }
      >
        <AclEditor
          resourceType="bucket"
          grants={grants}
          ownerId={current.ownerId}
          onChange={setGrants}
          accountErrors={isSubmitted ? accountErrors : []}
          isAcknowledged={isAcknowledged}
          onAcknowledgedChange={setIsAcknowledged}
        />
      </Container>
    </SettingForm>
  );
}

export function EditBucketAclPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title="Edit access control list (ACL)"
      infoTopic="ACLs"
      query={useBucketPermissions(bucketName)}
      resourceLabel="bucket permissions"
      selectSection={(permissions) => permissions.acl}
    >
      {(acl, { settings: { ownership }, reload }) =>
        ownership.status === 'ok' && !areAclsEnabled(ownership.value) ? (
          <Alert type="info" header="ACLs are disabled for this bucket">
            This bucket has the bucket owner enforced setting applied for Object Ownership. Edit
            Object Ownership to enable ACLs first.
          </Alert>
        ) : (
          <BucketAclForm bucketName={bucketName} current={acl} reload={reload} />
        )
      }
    </EditSettingPage>
  );
}
