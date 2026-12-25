import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { dialogFailure } from '../../../../components/dialog-failure';
import { DialogError } from '../../../../components/DialogError';
import { FormActions } from '../../../../components/FormActions';
import { useNotifications } from '../../../../shell/notifications';
import { usersGroupsPaths } from '../users-groups-paths';
import { useCreateGroup } from '../users-groups-queries';
import {
  EMPTY_GROUP_FORM,
  type GroupErrors,
  type GroupForm,
  hasGroupErrors,
  toCreateGroupInput,
  validateCreateGroupForm,
} from './group-form';
import { GroupFormFields } from './GroupFormFields';

const HTTP_CONFLICT = 409;

/** Built without a capture, with the fields the spec lists. */
export function CreateGroupPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createGroup = useCreateGroup(poolId);
  const [form, setForm] = useState<GroupForm>(EMPTY_GROUP_FORM);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [rejectedName, setRejectedName] = useState<{ name: string; message: string } | null>(null);
  const validationErrors = hasSubmitted ? validateCreateGroupForm(form) : {};
  const errors: GroupErrors = {
    ...validationErrors,
    groupName:
      rejectedName?.name === form.groupName.trim()
        ? rejectedName.message
        : validationErrors.groupName,
  };

  const failure = dialogFailure(
    createGroup.error?.status === HTTP_CONFLICT ? null : createGroup.error,
    'Failed to create group',
  );

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasGroupErrors(validateCreateGroupForm(form))) return;
    const input = toCreateGroupInput(form);
    createGroup.mutate(input, {
      onSuccess: (group) => {
        notify({ type: 'success', content: `Group ${group.groupName} created.` });
        navigate(usersGroupsPaths.group(poolId, group.groupName));
      },
      onError: (error) => {
        if (error.status === HTTP_CONFLICT) {
          setRejectedName({ name: input.groupName, message: error.message });
        }
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Create group</Header>}
        actions={
          <FormActions
            submitLabel="Create group"
            isSubmitting={createGroup.isPending}
            onCancel={() => navigate(usersGroupsPaths.groups(poolId))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Group information</Header>}>
            <GroupFormFields
              form={form}
              errors={errors}
              showGroupName
              allowNoRole
              onChange={(changes) => setForm((current) => ({ ...current, ...changes }))}
            />
          </Container>
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}
