import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { GroupPickerTable } from '../components/GroupPickerTable';
import { iamPaths } from '../iam-paths';
import { useAddUserToGroups, useUser } from '../iam-queries';

const GROUPS_TAB_ID = 'groups';

/** "Add user to groups" from the user Groups tab (built without a capture). */
export function AddUserToGroupsPage() {
  const { name: userName = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const user = useUser(userName);
  const addUserToGroups = useAddUserToGroups(userName);
  const [selectedNames, setSelectedNames] = useState<string[]>([]);
  const userPath = iamPaths.user(userName, GROUPS_TAB_ID);

  function submit(event: FormEvent): void {
    event.preventDefault();
    addUserToGroups.mutate(selectedNames, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Added ${userName} to ${selectedNames.join(', ')}.`,
        });
        navigate(userPath);
      },
      onError: (error) => reportError(error, 'Failed to add the user to groups'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Add user to groups</Header>}
        actions={
          <FormActions
            submitLabel="Add user to group(s)"
            isSubmitting={addUserToGroups.isPending}
            isSubmitDisabled={selectedNames.length === 0}
            onCancel={() => navigate(userPath)}
          />
        }
      >
        <GroupPickerTable
          title="User groups"
          selectedNames={selectedNames}
          onSelectionChange={setSelectedNames}
          excludedNames={user.data?.groupNames ?? []}
        />
      </Form>
    </form>
  );
}
