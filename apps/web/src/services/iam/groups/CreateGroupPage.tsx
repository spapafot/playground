import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { PolicyPickerTable } from '../components/PolicyPickerTable';
import { UserPickerTable } from '../components/UserPickerTable';
import { iamPaths } from '../iam-paths';
import { useCreateGroup } from '../iam-queries';
import { useProtectedReasons } from '../protected-entities/protected-entities';

const HTTP_CONFLICT = 409;
const MAX_GROUP_NAME_LENGTH = 128;
const GROUP_NAME_PATTERN = /^[\w+=,.@-]+$/;
const NAME_CONSTRAINT = "Maximum 128 characters. Use alphanumeric and '+=,.@-_' characters.";
const POLICIES_DESCRIPTION =
  'You can attach up to 10 policies to this user group. All the users in this group will have ' +
  'permissions that are defined in the selected policies.';

export function validateGroupName(groupName: string): string | undefined {
  const name = groupName.trim();
  if (!name) return 'Enter a user group name.';
  if (name.length > MAX_GROUP_NAME_LENGTH) {
    return `The user group name can have up to ${MAX_GROUP_NAME_LENGTH} characters.`;
  }
  if (!GROUP_NAME_PATTERN.test(name)) return "Use alphanumeric and '+=,.@-_' characters.";
  return undefined;
}

export function CreateGroupPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createGroup = useCreateGroup();
  const protectedReasons = useProtectedReasons();
  const [groupName, setGroupName] = useState('');
  const [userNames, setUserNames] = useState<string[]>([]);
  const [policyArns, setPolicyArns] = useState<string[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [rejectedName, setRejectedName] = useState<{ name: string; message: string } | null>(null);
  const nameError =
    rejectedName?.name === groupName.trim()
      ? rejectedName.message
      : hasSubmitted
        ? validateGroupName(groupName)
        : undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validateGroupName(groupName)) return;
    const name = groupName.trim();
    createGroup.mutate(
      {
        groupName: name,
        userNames: userNames.length > 0 ? userNames : undefined,
        policyArns: policyArns.length > 0 ? policyArns : undefined,
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `User group ${name} created.` });
          navigate(iamPaths.group(name));
        },
        onError: (error) => {
          if (error.status === HTTP_CONFLICT) {
            setRejectedName({ name, message: error.message });
            return;
          }
          reportError(error, 'Failed to create user group');
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Create user group</Header>}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button formAction="none" onClick={() => navigate(iamPaths.groups)}>
              Cancel
            </Button>
            <Button variant="primary" loading={createGroup.isPending}>
              Create user group
            </Button>
          </SpaceBetween>
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Name the group</Header>}>
            <FormField
              label="User group name"
              description="Enter a meaningful name to identify this group."
              constraintText={NAME_CONSTRAINT}
              errorText={nameError}
            >
              <Input
                value={groupName}
                ariaLabel="User group name"
                onChange={({ detail }) => setGroupName(detail.value)}
              />
            </FormField>
          </Container>
          <UserPickerTable
            title={
              <>
                Add users to the group - <i>Optional</i>
              </>
            }
            selectedNames={userNames}
            onSelectionChange={setUserNames}
            disabledReasonOf={protectedReasons.user}
          />
          <PolicyPickerTable
            title="Attach permissions policies - Optional"
            description={POLICIES_DESCRIPTION}
            columns={['type', 'usedAs', 'description']}
            selectedArns={policyArns}
            onSelectionChange={setPolicyArns}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
