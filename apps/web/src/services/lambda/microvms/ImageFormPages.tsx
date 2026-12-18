import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { toTagMap, type TagDraft } from '../../../utils/tags';
import { validateLambdaTags } from '../lambda-tags';
import { ExecutionRolePicker } from '../components/ExecutionRolePicker';
import { QueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import {
  hasErrors,
  NEW_IMAGE,
  toCreateImageInput,
  toSettingsDraft,
  toUpdateImageInput,
  validateImage,
  validateSettings,
  type ImageDraft,
  type ImageSettingsDraft,
} from './image-form';
import { ImageCodeFields, ImageConfigurationFields } from './ImageSettingsFields';
import {
  useCreateMicrovmImage,
  useMicrovmImage,
  useUpdateMicrovmImage,
  type MicrovmImageVersion,
} from './microvms-api';

const ROLE_OPTIONS = [
  {
    value: 'create',
    label: 'Create a new role',
    description: 'The new role may read the code package and write the build logs.',
  },
  { value: 'existing', label: 'Use an existing role' },
];
const BUILD_ROLE_DESCRIPTION = 'The role that the build uses to read the code package.';

export function CreateMicrovmImagePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createImage = useCreateMicrovmImage();
  const [draft, setDraft] = useState<ImageDraft>(NEW_IMAGE);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateImage(draft);
  const tagErrors = validateLambdaTags(tags);
  const shownErrors = isSubmitted ? errors : {};
  const change = (changes: Partial<ImageDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors(errors) || tagErrors.some((error) => error !== null)) return;
    createImage.mutate(toCreateImageInput(draft, toTagMap(tags)), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The MicroVM image ${draft.name} was created. Its first version is building.`,
        });
        navigate(lambdaPaths.microvmImage(draft.name));
      },
      onError: (error) => reportError(error, 'Failed to create the MicroVM image'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description="Build an image from a Dockerfile and your code. MicroVMs start from its snapshot."
          >
            Create MicroVM image
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create image"
            isSubmitting={createImage.isPending}
            onCancel={() => navigate(lambdaPaths.microvmImages)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Image settings</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText="Up to 64 letters, numbers, hyphens and underscores."
                errorText={shownErrors.name}
              >
                <Input
                  value={draft.name}
                  ariaLabel="Name"
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <ImageCodeFields value={draft} errors={shownErrors} onChange={change} />
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Permissions</Header>}>
            <SpaceBetween size="l">
              <FormField label="Build role" description={BUILD_ROLE_DESCRIPTION}>
                <RadioGroup
                  ariaLabel="Build role"
                  value={draft.usesExistingRole ? 'existing' : 'create'}
                  items={ROLE_OPTIONS}
                  onChange={({ detail }) =>
                    change({ usesExistingRole: detail.value === 'existing' })
                  }
                />
              </FormField>
              {draft.usesExistingRole && (
                <ExecutionRolePicker
                  roleArn={draft.roleArn}
                  onChange={(roleArn) => change({ roleArn })}
                  errorText={shownErrors.roleArn}
                />
              )}
            </SpaceBetween>
          </Container>
          <ImageConfigurationFields value={draft} errors={shownErrors} onChange={change} />
          <Container header={<Header variant="h2">Tags</Header>}>
            <TagsEditor
              tags={tags}
              onChange={setTags}
              keyErrors={isSubmitted ? tagErrors : undefined}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

function UpdateImageForm({ name, latest }: { name: string; latest: MicrovmImageVersion }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateImage = useUpdateMicrovmImage(name);
  const [draft, setDraft] = useState<ImageSettingsDraft>(() => toSettingsDraft(latest));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateSettings(draft, true);
  const shownErrors = isSubmitted ? errors : {};
  const backPath = lambdaPaths.microvmImage(name);
  const change = (changes: Partial<ImageSettingsDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors(errors)) return;
    updateImage.mutate(toUpdateImageInput(draft), {
      onSuccess: () => {
        notify({ type: 'success', content: `A new version of ${name} is building.` });
        navigate(backPath);
      },
      onError: (error) => reportError(error, 'Failed to update the MicroVM image'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description={`Builds a new version of the image. The settings start from version ${latest.version}.`}
          >
            Update {name}
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Build new version"
            isSubmitting={updateImage.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Image settings</Header>}>
            <ImageCodeFields value={draft} errors={shownErrors} onChange={change} />
          </Container>
          <Container header={<Header variant="h2">Permissions</Header>}>
            <ExecutionRolePicker
              roleArn={draft.roleArn}
              onChange={(roleArn) => change({ roleArn })}
              errorText={shownErrors.roleArn}
              description={BUILD_ROLE_DESCRIPTION}
            />
          </Container>
          <ImageConfigurationFields value={draft} errors={shownErrors} onChange={change} />
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function UpdateMicrovmImagePage() {
  const { image: name = '' } = useParams();
  const query = useMicrovmImage(name);
  return (
    <QueryState
      query={query}
      resourceLabel="MicroVM image"
      notFound={{
        name: name,
        backHref: lambdaPaths.microvmImages,
        backText: 'Go to MicroVM images',
      }}
    >
      {(image) => {
        const [latest] = image.versions;
        return latest ? <UpdateImageForm name={name} latest={latest} /> : null;
      }}
    </QueryState>
  );
}
