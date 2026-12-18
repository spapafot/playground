import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { AccessGrantsInstanceGate } from './AccessGrantsInstanceGate';
import { accessGrantsPaths } from './access-grants-paths';
import { useAccessGrantsLocations, useCreateAccessGrant } from './access-grants-queries';
import {
  EMPTY_GRANT_FORM,
  GRANTEE_TYPE_LABELS,
  previewScope,
  toGranteeId,
  toPermission,
  validateGrantForm,
  type GrantFormErrors,
  type GrantFormValues,
} from './access-grants-text';
import type { GranteeType } from './access-grants-types';

const GRANTEE_TYPE_ITEMS = Object.entries(GRANTEE_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

/** The one text field of the grantee types other than "Attribute". */
const GRANTEE_FIELDS: Record<
  Exclude<GranteeType, 'ATTRIBUTE'>,
  { label: string; description: string; placeholder?: string }
> = {
  DIRECTORY_USER: {
    label: 'Subject',
    description: "The user's name or ID, exactly as your identity provider sends it.",
  },
  DIRECTORY_GROUP: {
    label: 'Group name',
    description: 'The group name, exactly as it appears in IAM Identity Center.',
  },
  IAM: {
    label: 'IAM principal ARN',
    description: 'The ARN of an IAM user or role.',
    placeholder: 'arn:aws:iam::<account id>:role/<role name>',
  },
};

interface SectionProps {
  form: GrantFormValues;
  /** Empty until the form was submitted. */
  errors: GrantFormErrors;
  onChange: (update: Partial<GrantFormValues>) => void;
}

function ScopeSection({ form, errors, onChange }: SectionProps) {
  const { data: locations, error, isPending } = useAccessGrantsLocations();
  const options = (locations ?? []).map(({ id, scope }) => ({
    value: id,
    label: scope,
    description: id,
  }));

  return (
    <Container header={<Header variant="h2">Grant scope</Header>}>
      <SpaceBetween size="l">
        <FormField label="Location" errorText={errors.location}>
          <Select
            selectedOption={
              form.location ? { value: form.location.id, label: form.location.scope } : null
            }
            options={options}
            onChange={({ detail }) =>
              onChange({
                location: {
                  id: detail.selectedOption.value ?? '',
                  scope: detail.selectedOption.label ?? '',
                },
              })
            }
            placeholder="Choose a registered location"
            empty="No locations. Register one first."
            statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
            loadingText="Loading locations"
            errorText="The locations could not be loaded."
          />
        </FormField>
        <FormField
          label={
            <span>
              Subprefix - <i>optional</i>
            </span>
          }
          description="Narrows the grant to a part of the location. End it with * to cover every key that starts with it."
          errorText={errors.subprefix}
        >
          <Input
            value={form.subprefix}
            placeholder="reports/*"
            onChange={({ detail }) => onChange({ subprefix: detail.value })}
          />
        </FormField>
        <Checkbox
          checked={form.isObject}
          onChange={({ detail }) => onChange({ isObject: detail.checked })}
        >
          Grant scope is an object
        </Checkbox>
        <FormField label="Resulting grant scope">{previewScope(form) ?? EMPTY_VALUE}</FormField>
      </SpaceBetween>
    </Container>
  );
}

function GranteeFields({ form, errors, onChange }: SectionProps) {
  if (form.granteeType === 'ATTRIBUTE') {
    return (
      <SpaceBetween size="l">
        <FormField
          label="Key"
          description="The name of the runtime claim, for example department."
          errorText={errors.claimKey}
        >
          <Input
            value={form.claimKey}
            onChange={({ detail }) => onChange({ claimKey: detail.value })}
          />
        </FormField>
        <FormField
          label="Value"
          description="The value of the claim, for example Finance."
          errorText={errors.claimValue}
        >
          <Input
            value={form.claimValue}
            onChange={({ detail }) => onChange({ claimValue: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    );
  }
  const { label, description, placeholder } = GRANTEE_FIELDS[form.granteeType];
  return (
    <FormField label={label} description={description} errorText={errors.granteeId}>
      <Input
        value={form.granteeId}
        placeholder={placeholder}
        onChange={({ detail }) => onChange({ granteeId: detail.value })}
      />
    </FormField>
  );
}

function PermissionsSection(props: SectionProps) {
  const { form, errors, onChange } = props;
  return (
    <Container header={<Header variant="h2">Permissions and access</Header>}>
      <SpaceBetween size="l">
        <FormField label="Permission" errorText={errors.permission}>
          <SpaceBetween size="xs">
            <Checkbox
              checked={form.canRead}
              onChange={({ detail }) => onChange({ canRead: detail.checked })}
            >
              Read
            </Checkbox>
            <Checkbox
              checked={form.canWrite}
              onChange={({ detail }) => onChange({ canWrite: detail.checked })}
            >
              Write
            </Checkbox>
          </SpaceBetween>
        </FormField>
        <FormField
          label="Grantee identifier type"
          constraintText="S3 Access Grants doesn't check that the grantee exists."
        >
          <RadioGroup
            value={form.granteeType}
            items={GRANTEE_TYPE_ITEMS}
            onChange={({ detail }) =>
              onChange({ granteeType: detail.value as GranteeType, granteeId: '' })
            }
          />
        </FormField>
        <GranteeFields {...props} />
      </SpaceBetween>
    </Container>
  );
}

export function CreateGrantPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createGrant = useCreateAccessGrant();
  const [form, setForm] = useState(EMPTY_GRANT_FORM);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateGrantForm(form);
  const returnPath = accessGrantsPaths.tab('grants');
  const sectionProps: SectionProps = {
    form,
    errors: isSubmitted ? errors : {},
    onChange: (update) => setForm((current) => ({ ...current, ...update })),
  };

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (!form.location || Object.values(errors).some(Boolean)) return;
    createGrant.mutate(
      {
        locationId: form.location.id,
        ...(form.subprefix ? { subprefix: form.subprefix } : {}),
        ...(form.isObject ? { isObject: true } : {}),
        permission: toPermission(form),
        granteeType: form.granteeType,
        granteeId: toGranteeId(form),
      },
      {
        onSuccess: ({ id }) => {
          notify({ type: 'success', content: `Successfully created grant "${id}"` });
          navigate(returnPath);
        },
      },
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">Create grant</Header>}>
      <AccessGrantsInstanceGate action="create a grant">
        {() => (
          <form onSubmit={submit}>
            <Form
              errorText={createGrant.error?.message}
              actions={
                <FormActions
                  submitLabel="Create grant"
                  isSubmitting={createGrant.isPending}
                  onCancel={() => navigate(returnPath)}
                />
              }
            >
              <SpaceBetween size="l">
                <ScopeSection {...sectionProps} />
                <PermissionsSection {...sectionProps} />
              </SpaceBetween>
            </Form>
          </form>
        )}
      </AccessGrantsInstanceGate>
    </ContentLayout>
  );
}
