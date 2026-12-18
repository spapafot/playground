import { useState } from 'react';

import { LoadingState } from '../../../components/LoadingState';
import { DELETE_STATUS_LABELS } from '../components/ActionStatusView';
import { ConfirmationContainer, isConfirmed } from '../components/ConfirmationContainer';
import { s3Api } from '../s3-api';
import { useBucketProperties } from '../s3-queries';
import type { DeleteObjectsInput, ObjectRow } from '../s3-types';
import type { ActionResult } from './object-actions-api';
import { ObjectActionForm, type ObjectActionLabels } from './ObjectActionForm';
import { ObjectActionPage, type ObjectSelection } from './ObjectActionPage';

const LABELS: ObjectActionLabels = {
  ...DELETE_STATUS_LABELS,
  title: 'Delete objects',
  submit: 'Delete objects',
  success: 'Successfully deleted objects.',
};

const SHARED_NOTE =
  'If a folder is selected for deletion, all objects in the folder will be deleted, and any new ' +
  'objects added while the delete action is in progress might also be deleted. If an object is ' +
  'selected for deletion, any new objects with the same name that are uploaded before the delete ' +
  'action is completed will also be deleted.';

/** Without Bucket Versioning, and for chosen versions, the content is gone. */
const PERMANENT_DELETE = {
  note: "Deleting the specified objects can't be undone.",
  title: 'Permanently delete objects?',
  expectedText: 'permanently delete',
};
const DELETE_MARKER = {
  note:
    'Bucket Versioning is enabled, so deleting the specified objects adds delete markers to ' +
    'them. If you need to undo the delete action, you can delete the delete markers.',
  title: 'Delete objects?',
  expectedText: 'delete',
};

function toDeleteInput(rows: ObjectRow[]): DeleteObjectsInput {
  const input: DeleteObjectsInput = { keys: [], versions: [], prefixes: [] };
  for (const row of rows) {
    if (row.kind === 'folder') input.prefixes.push(row.key);
    else if (row.version) input.versions.push({ key: row.key, versionId: row.version.id });
    else input.keys.push(row.key);
  }
  return input;
}

async function deleteRows(bucketName: string, rows: ObjectRow[]): Promise<ActionResult> {
  const { deletedCount, failed } = await s3Api.deleteObjects(bucketName, toDeleteInput(rows));
  return { succeededCount: deletedCount, failed };
}

function DeleteObjectsForm({ selection }: { selection: ObjectSelection }) {
  const { bucketName, rows } = selection;
  const { data: properties, isPending } = useBucketProperties(bucketName);
  const [typedText, setTypedText] = useState('');
  if (isPending) return <LoadingState text="Loading bucket properties" />;

  const versioning = properties?.versioning;
  const keepsVersions = versioning?.status === 'ok' && versioning.value.status === 'Enabled';
  const deletesVersions = rows.some((row) => row.kind === 'file' && row.version);
  const { note, title, expectedText } =
    keepsVersions && !deletesVersions ? DELETE_MARKER : PERMANENT_DELETE;

  return (
    <ObjectActionForm
      selection={selection}
      labels={LABELS}
      notesType="warning"
      notes={[SHARED_NOTE, note]}
      isSubmitDisabled={!isConfirmed(typedText, expectedText)}
      prepare={() => () => deleteRows(bucketName, rows)}
      confirmation={
        <ConfirmationContainer
          title={title}
          label={`To confirm this action, enter "${expectedText}".`}
          expectedText={expectedText}
          value={typedText}
          onChange={setTypedText}
        />
      }
    />
  );
}

export function DeleteObjectsPage() {
  return (
    <ObjectActionPage>
      {(selection) => <DeleteObjectsForm selection={selection} />}
    </ObjectActionPage>
  );
}
