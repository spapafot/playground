import Alert from '@cloudscape-design/components/alert';

import { LoadingState } from '../../../components/LoadingState';
import { areAclsEnabled } from '../permissions/object-ownership';
import { useBucketPermissions } from '../s3-queries';
import { FOLDER_NOTE } from './edit-notes';
import { objectActionsApi, toActionTargets } from './object-actions-api';
import { ObjectActionForm, type ObjectActionLabels } from './ObjectActionForm';
import { ObjectActionPage, type ObjectSelection } from './ObjectActionPage';

const LABELS: ObjectActionLabels = {
  title: 'Make public',
  submit: 'Make public',
  success: 'Successfully edited public access.',
  succeeded: 'Successfully edited public access',
  failed: 'Failed to edit public access',
  error: 'Failed to edit public access',
};
const NOTES = [
  'The make public action enables public read access in the object access control list (ACL) ' +
    'settings.',
  'When public read access is enabled and not blocked by Block Public Access settings, anyone in ' +
    'the world can access the specified objects.',
  FOLDER_NOTE,
];

function MakePublicForm({ selection }: { selection: ObjectSelection }) {
  const { bucketName, rows } = selection;
  const { data: permissions, isPending } = useBucketPermissions(bucketName);
  if (isPending) return <LoadingState text="Loading bucket permissions" />;

  const ownership = permissions?.ownership;
  const isAclDisabled = ownership?.status === 'ok' && !areAclsEnabled(ownership.value);
  return (
    <ObjectActionForm
      selection={selection}
      labels={LABELS}
      notesType="warning"
      notes={NOTES}
      isSubmitDisabled={isAclDisabled}
      prepare={() => () => objectActionsApi.makePublic(bucketName, toActionTargets(rows))}
    >
      {isAclDisabled && (
        <Alert type="info" header="ACLs are disabled for this bucket">
          This bucket has the bucket owner enforced setting applied for Object Ownership. Use bucket
          policies to control access, or edit Object Ownership to enable ACLs first.
        </Alert>
      )}
    </ObjectActionForm>
  );
}

export function MakePublicPage() {
  return (
    <ObjectActionPage>{(selection) => <MakePublicForm selection={selection} />}</ObjectActionPage>
  );
}
