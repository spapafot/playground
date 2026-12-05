import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { TagsEditor } from '../../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { toTagMap } from '../../../../utils/tags';
import { ModelSelectField } from '../../components/ModelSelectField';
import { inferencePaths } from '../inference-paths';
import { useCreateInferenceProfile } from '../inference-queries';
import {
  hasProfileFormErrors,
  PROFILE_NAME_CONSTRAINT,
  type ProfileFormValues,
  validateProfileForm,
} from './profile-form';

const INITIAL_VALUES: ProfileFormValues = { name: '', description: '', model: null, tags: [] };

export function CreateInferenceProfilePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createProfile = useCreateInferenceProfile();
  const [values, setValues] = useState<ProfileFormValues>(INITIAL_VALUES);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateProfileForm(values);
  const shownErrors = hasSubmitted ? errors : null;

  function change(changes: Partial<ProfileFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasProfileFormErrors(errors) || !values.model) return;
    createProfile.mutate(
      {
        name: values.name,
        description: values.description || undefined,
        // A foundation model ARN for on-demand, or the chosen system profile's ARN
        copyFrom: values.model.invocationArn,
        tags: toTagMap(values.tags),
      },
      {
        onSuccess: (profile) => {
          notify({ type: 'success', content: `Inference profile ${profile.name} created.` });
          navigate(inferencePaths.profile(profile.id));
        },
        onError: (error) => reportError(error, 'Failed to create inference profile'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Create application inference profile" />}>
            Create application inference profile
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create application inference profile"
            isSubmitting={createProfile.isPending}
            onCancel={() => navigate(inferencePaths.profiles('application'))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Inference profile details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                stretch
                constraintText={PROFILE_NAME_CONSTRAINT}
                errorText={shownErrors?.name ?? undefined}
              >
                <Input
                  value={values.name}
                  placeholder="Enter name"
                  invalid={Boolean(shownErrors?.name)}
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                stretch
                constraintText="The description can have up to 200 characters."
                errorText={shownErrors?.description ?? undefined}
              >
                <Textarea
                  value={values.description}
                  placeholder="Enter description"
                  invalid={Boolean(shownErrors?.description)}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              <FormField
                label="Select model"
                description="Select a model to use with the inference profile."
                errorText={shownErrors?.model ?? undefined}
              >
                <ModelSelectField value={values.model} onChange={(model) => change({ model })} />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Use tags to filter and search for resources, and track AWS costs associated with your application inference profile."
              >
                Tags
              </Header>
            }
          >
            <TagsEditor
              tags={values.tags}
              onChange={(tags) => change({ tags })}
              keyErrors={shownErrors?.tags}
              additionalInfo={(remainingTags) => `You can add up to ${remainingTags} more tags.`}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
