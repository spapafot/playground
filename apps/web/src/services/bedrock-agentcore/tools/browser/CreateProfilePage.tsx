import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { type TagDraft, toTagMap, validateTags } from '../../../../utils/tags';
import { TagsContainer } from '../../components/TagsContainer';
import { toolsPaths } from '../tools-paths';
import { useCreateBrowserProfile } from '../tools-queries';
import {
  BROWSER_DESCRIPTION_CONSTRAINT,
  descriptionError,
  TOOL_NAME_CONSTRAINT,
  toolNameError,
} from './browser-form';

/** Built without a capture: a profile has a name and a description. */
export function CreateProfilePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createProfile = useCreateBrowserProfile();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError = hasSubmitted ? toolNameError(name) : null;
  const descriptionErrorText = hasSubmitted ? descriptionError(description) : null;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (toolNameError(name) || descriptionError(description)) return;
    if (validateTags(tags).some(Boolean)) return;
    createProfile.mutate(
      { name, description: description || undefined, tags: toTagMap(tags) },
      {
        onSuccess: (profile) => {
          notify({ type: 'success', content: `Profile ${profile.name} created.` });
          navigate(toolsPaths.browser('profiles'));
        },
        onError: (error) => reportError(error, 'Failed to create profile'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create profile</Header>}
        actions={
          <FormActions
            submitLabel="Create profile"
            isSubmitting={createProfile.isPending}
            onCancel={() => navigate(toolsPaths.browser('profiles'))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Profile details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText={TOOL_NAME_CONSTRAINT}
                errorText={nameError ?? undefined}
              >
                <Input
                  value={name}
                  placeholder="Enter name"
                  invalid={Boolean(nameError)}
                  onChange={({ detail }) => setName(detail.value)}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                constraintText={BROWSER_DESCRIPTION_CONSTRAINT}
                errorText={descriptionErrorText ?? undefined}
              >
                <Textarea
                  value={description}
                  placeholder="Enter description"
                  invalid={Boolean(descriptionErrorText)}
                  onChange={({ detail }) => setDescription(detail.value)}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <TagsContainer tags={tags} onChange={setTags} hasSubmitted={hasSubmitted} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
