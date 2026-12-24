import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { changedFields, isSameValue } from '../../../utils/changed-fields';
import { iamPaths } from '../iam-paths';
import type { PasswordPolicy } from './account-settings-api';
import {
  accountSettingsQueryKeys,
  usePasswordPolicy,
  useSavePasswordPolicy,
} from './account-settings-queries';
import {
  MAX_PASSWORD_AGE_DAYS,
  MAX_PASSWORD_LENGTH,
  MAX_REMEMBERED_PASSWORDS,
  MIN_PASSWORD_LENGTH,
  SYMBOLS_TEXT,
  toPasswordPolicy,
  toPasswordPolicyForm,
  validatePasswordPolicyForm,
  type PasswordPolicyErrors,
  type PasswordPolicyForm,
} from './password-policy-model';

type StrengthKey = 'requireUppercase' | 'requireLowercase' | 'requireNumbers' | 'requireSymbols';

const STRENGTH_OPTIONS: { key: StrengthKey; label: string }[] = [
  {
    key: 'requireUppercase',
    label: 'Require at least one uppercase letter from the Latin alphabet (A-Z)',
  },
  {
    key: 'requireLowercase',
    label: 'Require at least one lowercase letter from the Latin alphabet (a-z)',
  },
  { key: 'requireNumbers', label: 'Require at least one number' },
  {
    key: 'requireSymbols',
    label: `Require at least one non-alphanumeric character (${SYMBOLS_TEXT})`,
  },
];

interface CustomFieldsProps {
  form: PasswordPolicyForm;
  errors: PasswordPolicyErrors;
  onChange: (change: Partial<PasswordPolicyForm>) => void;
}

function CustomPolicyFields({ form, errors, onChange }: CustomFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Password minimum length"
        description="Enforce a minimum length of characters."
        constraintText={`Needs to be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH}.`}
        errorText={errors.minimumLength}
      >
        <Input
          type="number"
          inputMode="numeric"
          value={form.minimumLength}
          onChange={({ detail }) => onChange({ minimumLength: detail.value })}
        />
      </FormField>
      <FormField label="Password strength">
        <SpaceBetween size="xs">
          {STRENGTH_OPTIONS.map(({ key, label }) => (
            <Checkbox
              key={key}
              checked={form[key]}
              onChange={({ detail }) => onChange({ [key]: detail.checked })}
            >
              {label}
            </Checkbox>
          ))}
        </SpaceBetween>
      </FormField>
      <FormField label="Other requirements">
        <SpaceBetween size="xs">
          <Checkbox
            checked={form.expirePasswords}
            onChange={({ detail }) => onChange({ expirePasswords: detail.checked })}
          >
            Turn on password expiration
          </Checkbox>
          {form.expirePasswords && (
            <FormField
              label="Expire passwords in day(s)"
              constraintText={`Needs to be between 1 and ${MAX_PASSWORD_AGE_DAYS} days.`}
              errorText={errors.maxPasswordAge}
            >
              <Input
                type="number"
                inputMode="numeric"
                value={form.maxPasswordAge}
                onChange={({ detail }) => onChange({ maxPasswordAge: detail.value })}
              />
            </FormField>
          )}
          <Checkbox
            checked={form.expirePasswords && form.hardExpiry}
            disabled={!form.expirePasswords}
            onChange={({ detail }) => onChange({ hardExpiry: detail.checked })}
          >
            Password expiration requires administrator reset
          </Checkbox>
          <Checkbox
            checked={form.allowUsersToChangePassword}
            onChange={({ detail }) => onChange({ allowUsersToChangePassword: detail.checked })}
          >
            Allow users to change their own password
          </Checkbox>
          <Checkbox
            checked={form.preventReuse}
            onChange={({ detail }) => onChange({ preventReuse: detail.checked })}
          >
            Prevent password reuse
          </Checkbox>
          {form.preventReuse && (
            <FormField
              label="Remember password(s)"
              constraintText={`Needs to be between 1 and ${MAX_REMEMBERED_PASSWORDS}.`}
              errorText={errors.rememberedPasswords}
            >
              <Input
                type="number"
                inputMode="numeric"
                value={form.rememberedPasswords}
                onChange={({ detail }) => onChange({ rememberedPasswords: detail.value })}
              />
            </FormField>
          )}
        </SpaceBetween>
      </FormField>
    </SpaceBetween>
  );
}

function PasswordPolicyEditor({ policy }: { policy: PasswordPolicy | null }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const savePolicy = useSavePasswordPolicy();
  const opened = useLoadedState(accountSettingsQueryKeys.passwordPolicy, policy);
  const openedForm = toPasswordPolicyForm(opened.state);
  const [form, setForm] = useState(openedForm);
  const [showErrors, setShowErrors] = useState(false);
  const errors = showErrors ? validatePasswordPolicyForm(form) : {};

  function change(update: Partial<PasswordPolicyForm>): void {
    setForm((current) => ({ ...current, ...update }));
  }

  /** The fields that the user left alone follow the policy that is stored now. */
  function takeOver(storedPolicy: PasswordPolicy | null): void {
    // A policy that was deleted meanwhile is saved again as the form shows it
    if (storedPolicy === null) return;
    setForm((current) => ({
      ...toPasswordPolicyForm(storedPolicy),
      ...changedFields(openedForm, current),
    }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (Object.keys(validatePasswordPolicyForm(form)).length > 0) {
      setShowErrors(true);
      return;
    }
    const edited = toPasswordPolicy(form);
    if (isSameValue(edited, toPasswordPolicy(openedForm))) {
      navigate(iamPaths.accountSettings);
      return;
    }
    savePolicy.mutate(edited && { ...edited, loaded: opened.state }, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Password policy updated.' });
        navigate(iamPaths.accountSettings);
      },
      onError: (error) => {
        if (opened.reloadAfter(error, takeOver)) return;
        reportError(error, 'Failed to update the password policy');
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit password policy</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={savePolicy.isPending}
            onCancel={() => navigate(iamPaths.accountSettings)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Password policy</Header>}>
            <SpaceBetween size="l">
              <Tiles
                ariaLabel="Password policy"
                value={form.mode}
                onChange={({ detail }) =>
                  change({ mode: detail.value as PasswordPolicyForm['mode'] })
                }
                items={[
                  {
                    value: 'default',
                    label: 'IAM default',
                    description: 'Apply default password requirements.',
                  },
                  {
                    value: 'custom',
                    label: 'Custom',
                    description: 'Apply customized password requirements.',
                  },
                ]}
              />
              {form.mode === 'custom' && (
                <CustomPolicyFields form={form} errors={errors} onChange={change} />
              )}
            </SpaceBetween>
          </Container>
          {opened.hasChanged && opened.state && (
            <ChangedFieldsAlert setting="The password policy" />
          )}
          {opened.hasChanged && !opened.state && (
            <ChangedElsewhereAlert setting="The password policy">
              The custom policy was deleted, so the IAM default applies. Saving again stores yours.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function EditPasswordPolicyPage() {
  const query = usePasswordPolicy();
  const policy = freshData(query);
  // Null is an answer too: the account uses the IAM default
  if (policy !== undefined) return <PasswordPolicyEditor policy={policy} />;

  const { error, refetch } = query;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="password policy"
        onRetry={() => void refetch()}
      />
    );
  }
  return <LoadingState text="Loading password policy" />;
}
