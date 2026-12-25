import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { hasErrors } from '../components/form-errors';
import { DEFAULT_KMS_KEY, toKmsKeyArn, validateKmsKeyDraft } from '../components/kms-key-draft';
import { KmsKeySelection } from '../components/KmsKeySelection';
import {
  DESCRIPTION_CONSTRAINT,
  NAME_CONSTRAINT,
  validatePromptDescription,
  validatePromptName,
} from './prompt-form';
import { promptPaths } from './prompt-paths';
import { useCreatePrompt } from './prompt-queries';

/** The console's "Create prompt" dialog. Mount it only while it is open. */
export function CreatePromptModal({ onDismiss }: { onDismiss: () => void }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createPrompt = useCreatePrompt();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [encryptionKey, setEncryptionKey] = useState(DEFAULT_KMS_KEY);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = {
    name: validatePromptName(name),
    description: validatePromptDescription(description),
    encryptionKey: validateKmsKeyDraft(encryptionKey),
  };
  const shown = hasSubmitted ? errors : null;

  function create(): void {
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    createPrompt.mutate(
      {
        name,
        description: description.trim() || undefined,
        kmsKeyArn: toKmsKeyArn(encryptionKey),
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
    <FormModal
      header="Create prompt"
      saveLabel="Create"
      size="large"
      saving={createPrompt.isPending}
      error={dialogFailure(createPrompt.error, 'Failed to create prompt')}
      onSave={create}
      onDismiss={onDismiss}
    >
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
            <span>
              Description - <i>optional</i>
            </span>
          }
          constraintText={DESCRIPTION_CONSTRAINT}
          errorText={shown?.description}
        >
          <Textarea
            value={description}
            placeholder="Enter description"
            onChange={({ detail }) => setDescription(detail.value)}
          />
        </FormField>
        <KmsKeySelection
          value={encryptionKey}
          errorText={shown?.encryptionKey}
          onChange={setEncryptionKey}
        />
      </SpaceBetween>
    </FormModal>
  );
}
