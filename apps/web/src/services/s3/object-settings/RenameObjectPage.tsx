import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { SettingForm } from '../components/SettingForm';
import { objectActionsApi } from '../object-actions/object-actions-api';
import { getObjectName, getParentPrefix } from '../s3-format';
import { s3Paths } from '../s3-paths';
import { s3QueryKeys } from '../s3-queries';
import { useSaveBucketSetting } from '../use-save-bucket-setting';
import { ObjectSettingPage } from './ObjectSettingPage';

const FOLDER_DELIMITER = '/';

function getNameError(newName: string, currentName: string): string | undefined {
  if (!newName) return 'Enter a name.';
  if (newName.includes(FOLDER_DELIMITER)) return 'Object names can\'t contain "/".';
  return newName === currentName ? 'Enter a name that differs from the current one.' : undefined;
}

function RenameForm({ bucketName, objectKey }: { bucketName: string; objectKey: string }) {
  const currentName = getObjectName(objectKey);
  const [newName, setNewName] = useState(currentName);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const returnPath = s3Paths.folder(bucketName, getParentPrefix(objectKey));
  const { save, isSaving, errorText, clearError } = useSaveBucketSetting<string>({
    bucketName,
    save: (name) => objectActionsApi.rename(bucketName, objectKey, name),
    successText: `Successfully renamed object "${currentName}" to "${newName}".`,
    returnPath,
    removedQueryKey: s3QueryKeys.object(bucketName, { key: objectKey }),
  });
  const nameError = getNameError(newName, currentName);

  function submit(): void {
    setIsSubmitted(true);
    if (!nameError) save(newName);
  }

  return (
    <SettingForm cancelPath={returnPath} isSaving={isSaving} errorText={errorText} onSave={submit}>
      <Alert type="info">
        This action creates a copy of the object with the new name and a new last-modified date, and
        then deletes the original object.
      </Alert>
      <Container header={<Header variant="h2">Rename object</Header>}>
        <SpaceBetween size="l">
          <FormField label="Object name">{currentName}</FormField>
          <FormField
            label="New object name"
            constraintText={'Object names can\'t contain "/". The object stays in its folder.'}
            errorText={isSubmitted ? nameError : undefined}
          >
            <Input
              value={newName}
              spellcheck={false}
              autoComplete={false}
              onChange={({ detail }) => {
                setNewName(detail.value);
                clearError();
              }}
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </SettingForm>
  );
}

export function RenameObjectPage() {
  return (
    <ObjectSettingPage title="Rename object">
      {(bucketName, { key }) => <RenameForm bucketName={bucketName} objectKey={key} />}
    </ObjectSettingPage>
  );
}
