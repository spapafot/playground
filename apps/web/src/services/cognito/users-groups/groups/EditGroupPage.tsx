import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { dialogFailure } from '../../../../components/dialog-failure';
import { DialogError } from '../../../../components/DialogError';
import { FormActions } from '../../../../components/FormActions';
import { NotFoundState } from '../../../../components/NotFoundState';
import { useNotifications } from '../../../../shell/notifications';
import { EditFormLoader } from '../../EditFormLoader';
import { usersGroupsPaths } from '../users-groups-paths';
import { useGroup, useUpdateGroup } from '../users-groups-queries';
import type { CognitoGroup } from '../users-groups-types';
import {
  type GroupForm,
  hasGroupErrors,
  toGroupChanges,
  toGroupForm,
  validateEditGroupForm,
} from './group-form';
import { GroupFormFields } from './GroupFormFields';

function EditGroupForm({ poolId, group }: { poolId: string; group: CognitoGroup }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateGroup = useUpdateGroup(poolId, group.groupName);
  const [form, setForm] = useState<GroupForm>(() => toGroupForm(group));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateEditGroupForm(form, group) : {};
  const groupPath = usersGroupsPaths.group(poolId, group.groupName);
  const failure = dialogFailure(updateGroup.error, 'Failed to update group');

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasGroupErrors(validateEditGroupForm(form, group))) return;
    const changes = toGroupChanges(group, form);
    if (!changes) {
      navigate(groupPath);
      return;
    }
    updateGroup.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: `Group ${group.groupName} updated.` });
        navigate(groupPath);
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit group: {group.groupName}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateGroup.isPending}
            onCancel={() => navigate(groupPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Group information</Header>}>
            <GroupFormFields
              form={form}
              errors={errors}
              showGroupName={false}
              allowNoRole={group.roleArn === null}
              onChange={(changes) => setForm((current) => ({ ...current, ...changes }))}
            />
          </Container>
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: the group information that UpdateGroup changes. */
export function EditGroupPage() {
  const { poolId = '', groupName = '' } = useParams();
  return (
    <EditFormLoader
      query={useGroup(poolId, groupName)}
      resourceLabel="group"
      notFound={
        <NotFoundState
          title="Group not found"
          message={`The group ${groupName} does not exist in this user pool.`}
          backHref={usersGroupsPaths.groups(poolId)}
          backText="Go to Groups"
        />
      }
    >
      {(group) => <EditGroupForm poolId={poolId} group={group} />}
    </EditFormLoader>
  );
}
