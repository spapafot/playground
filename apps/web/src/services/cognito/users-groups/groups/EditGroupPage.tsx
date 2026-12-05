import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { usersGroupsPaths } from '../users-groups-paths';
import { useGroup, useUpdateGroup } from '../users-groups-queries';
import type { CognitoGroup } from '../users-groups-types';
import {
  type GroupForm,
  hasGroupErrors,
  toGroupForm,
  toUpdateGroupInput,
  validateEditGroupForm,
} from './group-form';
import { GroupFormFields } from './GroupFormFields';

function EditGroupForm({ poolId, group }: { poolId: string; group: CognitoGroup }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateGroup = useUpdateGroup(poolId, group.groupName);
  const [form, setForm] = useState<GroupForm>(() => toGroupForm(group));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateEditGroupForm(form, group) : {};
  const groupPath = usersGroupsPaths.group(poolId, group.groupName);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasGroupErrors(validateEditGroupForm(form, group))) return;
    updateGroup.mutate(toUpdateGroupInput(form), {
      onSuccess: () => {
        notify({ type: 'success', content: `Group ${group.groupName} updated.` });
        navigate(groupPath);
      },
      onError: (error) => reportError(error, 'Failed to update group'),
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
        <Container header={<Header variant="h2">Group information</Header>}>
          <GroupFormFields
            form={form}
            errors={errors}
            showGroupName={false}
            allowNoRole={group.roleArn === null}
            onChange={(changes) => setForm((current) => ({ ...current, ...changes }))}
          />
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture: the group information that UpdateGroup changes. */
export function EditGroupPage() {
  const { poolId = '', groupName = '' } = useParams();
  const group = useGroup(poolId, groupName);

  if (isNotFound(group.error)) {
    return (
      <NotFoundState
        title="Group not found"
        message={`The group ${groupName} does not exist in this user pool.`}
        backHref={usersGroupsPaths.groups(poolId)}
        backText="Go to Groups"
      />
    );
  }
  if (group.error) {
    return (
      <ResourceErrorAlert
        error={group.error}
        resourceLabel="group"
        onRetry={() => void group.refetch()}
      />
    );
  }
  if (!group.data) return <LoadingState text="Loading group" />;
  return <EditGroupForm poolId={poolId} group={group.data} />;
}
