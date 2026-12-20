import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { UserPickerTable } from '../components/UserPickerTable';
import { iamPaths } from '../iam-paths';
import { useAddUsersToGroup, useGroup } from '../iam-queries';
import { useProtectedReasons } from '../protected-entities/protected-entities';

const USERS_TAB_ID = 'users';

/** "Add users" from the user group Users tab (built without a capture). */
export function AddGroupUsersPage() {
  const { name: groupName = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const group = useGroup(groupName);
  const addUsers = useAddUsersToGroup(groupName);
  const protectedReasons = useProtectedReasons();
  const [selectedNames, setSelectedNames] = useState<string[]>([]);
  const groupPath = iamPaths.group(groupName, USERS_TAB_ID);

  function submit(event: FormEvent): void {
    event.preventDefault();
    addUsers.mutate(selectedNames, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Added ${selectedNames.join(', ')} to ${groupName}.`,
        });
        navigate(groupPath);
      },
      onError: (error) => reportError(error, 'Failed to add users'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Add users to {groupName}</Header>}
        actions={
          <FormActions
            submitLabel="Add users"
            isSubmitting={addUsers.isPending}
            isSubmitDisabled={selectedNames.length === 0}
            onCancel={() => navigate(groupPath)}
          />
        }
      >
        <UserPickerTable
          title="Other users"
          selectedNames={selectedNames}
          onSelectionChange={setSelectedNames}
          excludedNames={group.data?.userNames ?? []}
          disabledReasonOf={protectedReasons.user}
        />
      </Form>
    </form>
  );
}
