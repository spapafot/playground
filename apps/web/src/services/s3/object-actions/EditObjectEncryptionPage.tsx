import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import {
  BUCKET_DEFAULT_ENCRYPTION,
  isObjectEncryptionValid,
  toObjectEncryption,
} from '../encryption/object-encryption';
import {
  ENCRYPTION_DESCRIPTION,
  ObjectEncryptionFields,
} from '../encryption/ObjectEncryptionFields';
import { isDirectoryBucketName } from '../directory-buckets/directory-bucket-name';
import { COPY_EDIT_NOTES, FOLDER_NOTE } from './edit-notes';
import { objectActionsApi, toActionTargets } from './object-actions-api';
import { ObjectActionForm, type ObjectActionLabels } from './ObjectActionForm';
import { ObjectActionPage, type ObjectSelection } from './ObjectActionPage';

const LABELS: ObjectActionLabels = {
  title: 'Edit server-side encryption',
  submit: 'Save changes',
  success: 'Successfully edited server-side encryption.',
  succeeded: 'Successfully edited',
  failed: 'Failed to edit',
  error: 'Failed to edit server-side encryption',
};

function EncryptionForm({ selection }: { selection: ObjectSelection }) {
  const { bucketName, rows } = selection;
  const [encryption, setEncryption] = useState(BUCKET_DEFAULT_ENCRYPTION);
  const [showErrors, setShowErrors] = useState(false);

  function prepare() {
    setShowErrors(true);
    if (!isObjectEncryptionValid(encryption)) return null;
    return () =>
      objectActionsApi.setEncryption(
        bucketName,
        toActionTargets(rows),
        toObjectEncryption(encryption),
      );
  }

  return (
    <ObjectActionForm
      selection={selection}
      labels={LABELS}
      notes={[...COPY_EDIT_NOTES, FOLDER_NOTE]}
      prepare={prepare}
    >
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Server-side encryption" />}
            description={ENCRYPTION_DESCRIPTION}
          >
            Server-side encryption
          </Header>
        }
      >
        <ObjectEncryptionFields
          value={encryption}
          onChange={setEncryption}
          purpose="edit"
          showErrors={showErrors}
          isDirectoryBucket={isDirectoryBucketName(bucketName)}
        />
      </Container>
    </ObjectActionForm>
  );
}

export function EditObjectEncryptionPage() {
  return (
    <ObjectActionPage>{(selection) => <EncryptionForm selection={selection} />}</ObjectActionPage>
  );
}
