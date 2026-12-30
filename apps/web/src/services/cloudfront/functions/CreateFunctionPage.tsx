import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { FunctionSettings } from '../cloudfront-types';
import { FormPage } from '../forms/FormPage';
import { DEFAULT_RUNTIME, descriptionError, functionNameError } from './function-form';
import { useCreateFunction } from './function-queries';
import { DescriptionField, RuntimeField } from './FunctionSettingsFields';

export function CreateFunctionPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const create = useCreateFunction();
  const [name, setName] = useState('');
  const [settings, setSettings] = useState<FunctionSettings>({
    description: '',
    runtime: DEFAULT_RUNTIME,
  });
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError = functionNameError(name);
  const tooLong = descriptionError(settings);
  const tagErrors = validateTags(tags);
  const change = (changes: Partial<FunctionSettings>) =>
    setSettings((current) => ({ ...current, ...changes }));

  function submit(): boolean {
    setHasSubmitted(true);
    if (nameError || tooLong || tagErrors.some((error) => error !== null)) return false;
    create.mutate(
      { name, ...settings, tags: toTagMap(tags) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Function ${name} was created.` });
          navigate(cloudFrontPaths.function(name));
        },
      },
    );
    return true;
  }

  return (
    <FormPage
      title="Create function"
      submitLabel="Create"
      isSubmitting={create.isPending}
      onSubmit={submit}
      onCancel={() => navigate(cloudFrontPaths.functions)}
      failure={dialogFailure(create.error, 'Failed to create function')}
    >
      <Container header={<Header variant="h2">Function details</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Function name"
            description="Enter a name for the function."
            constraintText="Use only letters, numbers, hyphens, or underscores with no spaces."
            errorText={hasSubmitted ? nameError : undefined}
          >
            <Input value={name} onChange={({ detail }) => setName(detail.value)} />
          </FormField>
          <DescriptionField
            value={settings.description}
            error={hasSubmitted ? tooLong : undefined}
            onChange={(description) => change({ description })}
          />
          <RuntimeField value={settings.runtime} onChange={(runtime) => change({ runtime })} />
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."
          >
            Tags - <i>optional</i>
          </Header>
        }
      >
        <TagsEditor tags={tags} keyErrors={hasSubmitted ? tagErrors : []} onChange={setTags} />
      </Container>
    </FormPage>
  );
}
