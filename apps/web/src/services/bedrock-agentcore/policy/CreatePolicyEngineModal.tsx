import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { type TagDraft, validateTags } from '../../../utils/tags';
import { OptionalLabel } from '../components/OptionalLabel';
import { SubSection } from '../components/SubSection';
import { suggestName } from '../components/suggested-names';
import {
  descriptionError,
  MAX_DESCRIPTION_LENGTH,
  NAME_CONSTRAINT,
  nameError,
  toCreatePolicyEngineInput,
} from './policy-form';
import { policyPaths } from './policy-paths';
import { useCreatePolicyEngine } from './policy-queries';

const NAME_PREFIX = 'PolicyEngine_';

/** Mount it only while it is open, so that each policy engine gets a name of its own. */
export function CreatePolicyEngineModal({ onDismiss }: { onDismiss: () => void }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const creation = useCreatePolicyEngine();
  const [name, setName] = useState(() => suggestName(NAME_PREFIX));
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = { name: nameError(name), description: descriptionError(description) };
  const tagErrors = validateTags(tags);

  function create(): void {
    setHasSubmitted(true);
    if (creation.isPending || [errors.name, errors.description, ...tagErrors].some(Boolean)) return;
    creation.mutate(toCreatePolicyEngineInput({ name, description }, tags), {
      onSuccess: (engine) => {
        notify({ type: 'success', content: `Policy engine ${engine.name} is being created.` });
        navigate(policyPaths.engine(engine.id));
      },
    });
  }

  // Lets Enter in the name field create the policy engine, like the primary button
  function submit(event: FormEvent): void {
    event.preventDefault();
    create();
  }

  return (
    <FormModal
      header="Create policy engine"
      saveLabel="Create policy engine"
      saving={creation.isPending}
      error={dialogFailure(creation.error, 'Failed to create policy engine')}
      onSave={create}
      onDismiss={onDismiss}
    >
      <form onSubmit={submit} noValidate>
        <SpaceBetween size="m">
          <Box color="text-body-secondary">
            Create a policy engine and then you can create multiple policies within it.
          </Box>
          <FormField
            label="Name"
            constraintText={NAME_CONSTRAINT}
            errorText={hasSubmitted && errors.name}
          >
            <Input value={name} onChange={({ detail }) => setName(detail.value)} />
          </FormField>
          <FormField
            label={<OptionalLabel>Description</OptionalLabel>}
            constraintText={`Description must be 1 to ${MAX_DESCRIPTION_LENGTH} characters. Character count: ${description.length}/${MAX_DESCRIPTION_LENGTH}`}
            errorText={hasSubmitted && errors.description}
          >
            <Textarea
              value={description}
              placeholder="Enter a description"
              onChange={({ detail }) => setDescription(detail.value)}
            />
          </FormField>
          <SubSection
            header="Additional settings"
            startsOpen={false}
            hasError={hasSubmitted && tagErrors.some(Boolean)}
          >
            <FormField label={<OptionalLabel>Tags</OptionalLabel>} stretch>
              <TagsEditor
                tags={tags}
                keyErrors={hasSubmitted ? tagErrors : []}
                onChange={setTags}
              />
            </FormField>
          </SubSection>
        </SpaceBetween>
      </form>
    </FormModal>
  );
}
