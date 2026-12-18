import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications } from '../../../shell/notifications';
import { CreateTagsSection } from '../shared/CreateTagsSection';
import { useTagDrafts } from '../shared/use-tag-drafts';
import {
  canCreateDirectory,
  EMPTY_ACCESS_POINT_FORM,
  toAccessPointInput,
  validateAccessPointForm,
  type AccessPointFormErrors,
  type AccessPointFormValues,
} from './access-point-form';
import { nameTagOf, withNameTag } from './file-system-name-tag';
import { fileSystemPaths } from './file-systems-paths';
import { useCreateFileSystemAccessPoint } from './file-systems-queries';

interface SectionProps {
  form: AccessPointFormValues;
  /** Empty until the form was submitted. */
  errors: AccessPointFormErrors;
  onChange: (update: Partial<AccessPointFormValues>) => void;
}

type TextFieldKey = Exclude<keyof AccessPointFormValues, 'hasPosixUser' | 'createsDirectory'>;

interface TextFieldProps extends SectionProps {
  field: TextFieldKey;
  label: ReactNode;
  description?: string;
  constraintText?: string;
  placeholder?: string;
  isNumber?: boolean;
}

function TextField({
  form,
  errors,
  onChange,
  field,
  placeholder,
  isNumber = false,
  ...fieldProps
}: TextFieldProps) {
  return (
    <FormField {...fieldProps} errorText={errors[field]}>
      <Input
        type={isNumber ? 'number' : 'text'}
        inputMode={isNumber ? 'numeric' : undefined}
        value={form[field]}
        placeholder={placeholder}
        onChange={({ detail }) => onChange({ [field]: detail.value })}
      />
    </FormField>
  );
}

function optional(label: string): ReactNode {
  return (
    <span>
      {label} - <i>optional</i>
    </span>
  );
}

function DetailsSection(props: SectionProps) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <SpaceBetween size="l">
        <TextField {...props} field="name" label={optional('Name')} />
        <TextField
          {...props}
          field="path"
          label={optional('Root directory path')}
          description="Clients that use this access point see only this directory and its subdirectories."
          constraintText="The root directory of the file system when left empty."
          placeholder="/data"
        />
      </SpaceBetween>
    </Container>
  );
}

function PosixUserSection(props: SectionProps) {
  const { form, onChange } = props;
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The identity that every file operation through this access point uses."
        >
          {optional('POSIX user')}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Toggle
          checked={form.hasPosixUser}
          onChange={({ detail }) => onChange({ hasPosixUser: detail.checked })}
        >
          Enforce a POSIX user
        </Toggle>
        {form.hasPosixUser && (
          <SpaceBetween size="l">
            <TextField {...props} field="uid" label="User ID" isNumber />
            <TextField {...props} field="gid" label="Group ID" isNumber />
            <TextField
              {...props}
              field="secondaryGids"
              label={optional('Secondary group IDs')}
              constraintText="Separate IDs with commas."
            />
          </SpaceBetween>
        )}
      </SpaceBetween>
    </Container>
  );
}

function CreationPermissionsSection(props: SectionProps) {
  const { form, onChange } = props;
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="S3 Files creates the root directory with this owner when it doesn't exist."
        >
          {optional('Root directory creation permissions')}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Toggle
          checked={form.createsDirectory}
          onChange={({ detail }) => onChange({ createsDirectory: detail.checked })}
        >
          Create the root directory
        </Toggle>
        {form.createsDirectory && (
          <SpaceBetween size="l">
            <TextField {...props} field="ownerUid" label="Owner user ID" isNumber />
            <TextField {...props} field="ownerGid" label="Owner group ID" isNumber />
            <TextField
              {...props}
              field="permissions"
              label="Permissions"
              description="The Unix mode of the directory."
            />
          </SpaceBetween>
        )}
      </SpaceBetween>
    </Container>
  );
}

export function CreateFileSystemAccessPointPage() {
  const { fileSystem: fileSystemId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createAccessPoint = useCreateFileSystemAccessPoint(fileSystemId);
  const [form, setForm] = useState(EMPTY_ACCESS_POINT_FORM);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const tagDrafts = useTagDrafts(isSubmitted, nameTagOf(form.name));
  const errors = validateAccessPointForm(form);
  const returnPath = fileSystemPaths.tab(fileSystemId, 'access-points');
  const sectionProps: SectionProps = {
    form,
    errors: isSubmitted ? errors : {},
    onChange: (update) => setForm((current) => ({ ...current, ...update })),
  };

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (Object.values(errors).some(Boolean) || tagDrafts.hasErrors) return;
    createAccessPoint.mutate(
      {
        ...toAccessPointInput(form),
        ...withNameTag(form.name, tagDrafts.optionalTagMap().tags),
      },
      {
        onSuccess: ({ id }) => {
          notify({ type: 'success', content: `Successfully created access point "${id}"` });
          navigate(returnPath);
        },
      },
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">Create access point</Header>}>
      <form onSubmit={submit}>
        <Form
          errorText={createAccessPoint.error?.message}
          actions={
            <FormActions
              submitLabel="Create access point"
              isSubmitting={createAccessPoint.isPending}
              onCancel={() => navigate(returnPath)}
            />
          }
        >
          <SpaceBetween size="l">
            <DetailsSection {...sectionProps} />
            <PosixUserSection {...sectionProps} />
            {canCreateDirectory(form) && <CreationPermissionsSection {...sectionProps} />}
            <CreateTagsSection
              resourceLabel="access points"
              tags={tagDrafts.tags}
              keyErrors={tagDrafts.shownErrors}
              onChange={tagDrafts.setTags}
            />
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}
