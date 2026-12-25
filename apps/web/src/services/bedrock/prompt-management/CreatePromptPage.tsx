import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { KmsKeyField } from '../../../components/KmsKeyField';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import {
  NAME_CONSTRAINT,
  validateKmsKeyArn,
  validatePromptDescription,
  validatePromptName,
} from './prompt-form';
import { promptPaths } from './prompt-paths';
import { useCreatePrompt } from './prompt-queries';

/** Built without a capture, from the steps in the AWS documentation. */
export function CreatePromptPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createPrompt = useCreatePrompt();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [usesCustomKey, setUsesCustomKey] = useState(false);
  const [kmsKeyArn, setKmsKeyArn] = useState('');
  const [tags, setTags] = useState<TagDraft[]>([]);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = {
    name: validatePromptName(name),
    description: validatePromptDescription(description),
    kmsKeyArn: usesCustomKey ? validateKmsKeyArn(kmsKeyArn) : undefined,
  };
  const tagErrors = validateTags(tags);
  const shown = hasSubmitted ? errors : null;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    const isValid =
      Object.values(errors).every((error) => error === undefined) &&
      tagErrors.every((error) => error === null);
    if (!isValid) return;
    createPrompt.mutate(
      {
        name,
        description: description.trim() || undefined,
        kmsKeyArn: usesCustomKey ? kmsKeyArn.trim() : undefined,
        tags: tags.length > 0 ? toTagMap(tags) : undefined,
      },
      {
        onSuccess: (prompt) => {
          notify({ type: 'success', content: `Prompt ${prompt.name} created.` });
          navigate(promptPaths.builder(prompt.id));
        },
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create prompt</Header>}
        errorText={createPrompt.error?.message}
        actions={
          <FormActions
            submitLabel="Create prompt"
            isSubmitting={createPrompt.isPending}
            onCancel={() => navigate(promptPaths.list)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Prompt details</Header>}>
            <SpaceBetween size="l">
              <FormField label="Name" constraintText={NAME_CONSTRAINT} errorText={shown?.name}>
                <Input
                  value={name}
                  placeholder="Enter name"
                  onChange={({ detail }) => setName(detail.value)}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                constraintText="The description can have up to 200 characters."
                errorText={shown?.description}
              >
                <Textarea
                  value={description}
                  placeholder="Enter description"
                  onChange={({ detail }) => setDescription(detail.value)}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">KMS key selection</Header>}>
            <SpaceBetween size="l">
              <Checkbox
                checked={usesCustomKey}
                description="By default, an AWS managed key encrypts the prompt."
                onChange={({ detail }) => setUsesCustomKey(detail.checked)}
              >
                Customize encryption settings (advanced)
              </Checkbox>
              {usesCustomKey && (
                <KmsKeyField
                  value={kmsKeyArn}
                  description="Choose a key or enter its ARN."
                  errorText={shown?.kmsKeyArn}
                  onChange={setKmsKeyArn}
                />
              )}
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2">
                Tags - <i>optional</i>
              </Header>
            }
          >
            <TagsEditor tags={tags} keyErrors={hasSubmitted ? tagErrors : []} onChange={setTags} />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
