import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { dialogFailure } from '../../../../components/dialog-failure';
import { DialogError } from '../../../../components/DialogError';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { useUserPool } from '../../cognito-queries';
import type { UserPoolDetail } from '../../cognito-types';
import { PasswordField } from '../components/PasswordField';
import { describePasswordPolicy } from '../password-policy';
import { userDisplayName } from '../user-format';
import { usersGroupsPaths } from '../users-groups-paths';
import { useCreateUser } from '../users-groups-queries';
import {
  conflictField,
  type CreateUserErrors,
  type CreateUserField,
  type CreateUserForm,
  EMPTY_CREATE_USER_FORM,
  hasErrors,
  type Invitation,
  isConflict,
  type PasswordChoice,
  signInFieldsOf,
  toCreateUserInput,
  validateCreateUserForm,
} from './create-user-form';

const INVITATION_ITEMS: { value: Invitation; label: string }[] = [
  { value: 'NONE', label: "Don't send an invitation" },
  { value: 'EMAIL', label: 'Send an email invitation' },
];

const PASSWORD_ITEMS: { value: PasswordChoice; label: string }[] = [
  { value: 'generate', label: 'Generate a password' },
  { value: 'set', label: 'Set a password' },
];

interface RejectedValue {
  field: CreateUserField;
  value: string;
  message: string;
}

function optionalLabel(label: string, required: boolean): string {
  return required ? label : `${label} - optional`;
}

/** Built without a capture, from the console's Create user form. */
function CreateUserFormContent({ pool }: { pool: UserPoolDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createUser = useCreateUser(pool.id);
  const [form, setForm] = useState<CreateUserForm>(EMPTY_CREATE_USER_FORM);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [rejected, setRejected] = useState<RejectedValue | null>(null);
  const fields = signInFieldsOf(pool, form.invitation);
  const validationErrors: CreateUserErrors = hasSubmitted
    ? validateCreateUserForm(form, fields, pool.passwordPolicy)
    : {};
  const usersPath = usersGroupsPaths.users(pool.id);

  const failure = dialogFailure(
    createUser.error && isConflict(createUser.error.status) ? null : createUser.error,
    'Failed to create user',
  );

  function errorFor(field: CreateUserField): string | undefined {
    if (rejected?.field === field && rejected.value === form[field].trim()) return rejected.message;
    return validationErrors[field];
  }

  function update<Key extends keyof CreateUserForm>(key: Key, value: CreateUserForm[Key]): void {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(validateCreateUserForm(form, fields, pool.passwordPolicy))) return;
    const input = toCreateUserInput(form, fields);
    createUser.mutate(input, {
      onSuccess: (user) => {
        notify({ type: 'success', content: `User ${userDisplayName(user)} created.` });
        navigate(usersPath);
      },
      onError: (error) => {
        if (isConflict(error.status)) {
          const field = conflictField(fields, input);
          setRejected({ field, value: form[field].trim(), message: error.message });
        }
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Create user</Header>}
        actions={
          <FormActions
            submitLabel="Create user"
            isSubmitting={createUser.isPending}
            onCancel={() => navigate(usersPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">User information</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Invitation message"
                description="Choose whether Cognito sends the new user an invitation with a temporary password."
              >
                <RadioGroup
                  ariaLabel="Invitation message"
                  value={form.invitation}
                  items={INVITATION_ITEMS}
                  onChange={({ detail }) => update('invitation', detail.value as Invitation)}
                />
              </FormField>
              {fields.hasUserName && (
                <FormField
                  label="User name"
                  description="A user name of the user's choice. It can't be changed later."
                  errorText={errorFor('userName')}
                >
                  <Input
                    value={form.userName}
                    ariaLabel="User name"
                    autoComplete={false}
                    onChange={({ detail }) => update('userName', detail.value)}
                  />
                </FormField>
              )}
              <SpaceBetween size="xs">
                <FormField
                  label={optionalLabel('Email address', fields.emailRequired)}
                  errorText={errorFor('email')}
                >
                  <Input
                    type="email"
                    value={form.email}
                    autoComplete={false}
                    onChange={({ detail }) => update('email', detail.value)}
                  />
                </FormField>
                <Checkbox
                  checked={form.emailVerified}
                  onChange={({ detail }) => update('emailVerified', detail.checked)}
                >
                  Mark email address as verified
                </Checkbox>
              </SpaceBetween>
              <SpaceBetween size="xs">
                <FormField
                  label={optionalLabel('Phone number', fields.phoneRequired)}
                  constraintText="Include the plus sign and country code, for example +12065551212."
                  errorText={errorFor('phoneNumber')}
                >
                  <Input
                    type="text"
                    inputMode="tel"
                    value={form.phoneNumber}
                    autoComplete={false}
                    onChange={({ detail }) => update('phoneNumber', detail.value)}
                  />
                </FormField>
                <Checkbox
                  checked={form.phoneNumberVerified}
                  onChange={({ detail }) => update('phoneNumberVerified', detail.checked)}
                >
                  Mark phone number as verified
                </Checkbox>
              </SpaceBetween>
              <FormField
                label="Temporary password"
                description="The user must change the temporary password at the first sign-in."
              >
                <RadioGroup
                  ariaLabel="Temporary password"
                  value={form.passwordChoice}
                  items={PASSWORD_ITEMS}
                  onChange={({ detail }) =>
                    update('passwordChoice', detail.value as PasswordChoice)
                  }
                />
              </FormField>
              {form.passwordChoice === 'set' && (
                <PasswordField
                  label="Password"
                  value={form.password}
                  constraintText={describePasswordPolicy(pool.passwordPolicy)}
                  errorText={errorFor('password')}
                  onChange={(password) => update('password', password)}
                />
              )}
            </SpaceBetween>
          </Container>
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function CreateUserPage() {
  const { poolId = '' } = useParams();
  const pool = useUserPool(poolId);
  if (pool.error) {
    return (
      <ResourceErrorAlert
        error={pool.error}
        resourceLabel="user pool"
        onRetry={() => void pool.refetch()}
      />
    );
  }
  if (!pool.data) return <LoadingState text="Loading user pool" />;
  return <CreateUserFormContent pool={pool.data} />;
}
