import { useState } from 'react';

import { DEFAULT_STORAGE_CLASS } from '../storage-class/storage-classes';
import { StorageClassTable } from '../storage-class/StorageClassTable';
import { COPY_EDIT_NOTES, FOLDER_NOTE } from './edit-notes';
import { objectActionsApi, toActionTargets } from './object-actions-api';
import { ObjectActionForm, type ObjectActionLabels } from './ObjectActionForm';
import { ObjectActionPage, type ObjectSelection } from './ObjectActionPage';

const LABELS: ObjectActionLabels = {
  title: 'Edit storage class',
  submit: 'Save changes',
  success: 'Successfully edited storage class.',
  succeeded: 'Successfully edited',
  failed: 'Failed to edit',
  error: 'Failed to edit storage class',
};

function StorageClassForm({ selection }: { selection: ObjectSelection }) {
  const { bucketName, rows } = selection;
  const [firstRow] = rows;
  const [storageClass, setStorageClass] = useState(
    (firstRow?.kind === 'file' && firstRow.storageClass) || DEFAULT_STORAGE_CLASS,
  );
  return (
    <ObjectActionForm
      selection={selection}
      labels={LABELS}
      notes={[...COPY_EDIT_NOTES, FOLDER_NOTE]}
      prepare={() => () =>
        objectActionsApi.setStorageClass(bucketName, toActionTargets(rows), storageClass)
      }
    >
      <StorageClassTable value={storageClass} onChange={setStorageClass} />
    </ObjectActionForm>
  );
}

export function EditStorageClassPage() {
  return (
    <ObjectActionPage>{(selection) => <StorageClassForm selection={selection} />}</ObjectActionPage>
  );
}
