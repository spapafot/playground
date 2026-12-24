import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';

import { getAccountGrantErrors, hasPublicGrant } from '../acl/acl-grants';
import { AclEditor } from '../acl/AclEditor';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { FormGate } from '../components/FormGate';
import { SettingForm } from '../components/SettingForm';
import { useObjectAcl } from '../object/use-object-acl';
import { objectActionsApi } from '../object-actions/object-actions-api';
import { areAclsEnabled } from '../permissions/object-ownership';
import { OBJECT_ACL_DESCRIPTION } from '../permissions/permission-descriptions';
import { s3Paths } from '../s3-paths';
import { useBucketPermissions } from '../s3-queries';
import type { AccessControlList, AclGrant, ObjectRef } from '../s3-types';
import { useSaveLoadedSetting } from '../use-save-bucket-setting';
import { ObjectSettingPage } from './ObjectSettingPage';

interface ObjectAclFormProps {
  bucketName: string;
  object: ObjectRef;
  current: AccessControlList;
  reload: () => Promise<AccessControlList | undefined>;
}

function ObjectAclForm({ bucketName, object, current, reload }: ObjectAclFormProps) {
  const [grants, setGrants] = useState(current.grants);
  const [isAcknowledged, setIsAcknowledged] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const returnPath = s3Paths.object(bucketName, object, 'permissions');
  const { save, isSaving, errorText, hasChanged } = useSaveLoadedSetting<
    AclGrant[],
    AccessControlList
  >({
    bucketName,
    openedWith: current,
    openedInput: current.grants,
    reload,
    save: (input, loaded) => objectActionsApi.putAcl(bucketName, object, input, loaded),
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
          <Header variant="h2" description={OBJECT_ACL_DESCRIPTION}>
            Access control list (ACL)
          </Header>
        }
      >
        <AclEditor
          resourceType="object"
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

function ObjectAclEditor({
  bucketName,
  object,
}: Pick<ObjectAclFormProps, 'bucketName' | 'object'>) {
  const acl = useObjectAcl(bucketName, object);
  return (
    <FormGate query={useBucketPermissions(bucketName)} resourceLabel="bucket permissions">
      {({ ownership }) =>
        ownership.status === 'ok' && !areAclsEnabled(ownership.value) ? (
          <Alert type="info" header="ACLs are disabled for this bucket">
            This bucket has the bucket owner enforced setting applied for Object Ownership. Use
            bucket policies to control access, or edit Object Ownership to enable ACLs first.
          </Alert>
        ) : (
          <FormGate query={acl} resourceLabel="access control list">
            {(current, reload) => (
              <ObjectAclForm
                bucketName={bucketName}
                object={object}
                current={current}
                reload={reload}
              />
            )}
          </FormGate>
        )
      }
    </FormGate>
  );
}

export function EditObjectAclPage() {
  return (
    <ObjectSettingPage title="Edit access control list (ACL)">
      {(bucketName, object) => <ObjectAclEditor bucketName={bucketName} object={object} />}
    </ObjectSettingPage>
  );
}
