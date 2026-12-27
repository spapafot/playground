import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
import { DEFAULT_KMS_KEY, toKmsKeyArn, validateKmsKeyDraft } from '../../components/kms-key-draft';
import { ModelKeyField } from '../components/ModelKeyField';
import { useCopyCustomModel } from '../customization-queries';
import { MODEL_NAME_CONSTRAINT, validateCustomModelName } from '../form/common-job-form';

interface CopyCustomModelModalProps {
  model: { arn: string; name: string };
  onDismiss: () => void;
  onCopied?: () => void;
}

/** Built without a capture, and without "Destination Region": Playground has one Region. */
export function CopyCustomModelModal({ model, onDismiss, onCopied }: CopyCustomModelModalProps) {
  const { notify } = useNotifications();
  const copyModel = useCopyCustomModel(model.arn);
  const [targetModelName, setTargetModelName] = useState('');
  const [modelKey, setModelKey] = useState(DEFAULT_KMS_KEY);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError = validateCustomModelName(targetModelName);
  const keyError = validateKmsKeyDraft(modelKey);

  function save(): void {
    setHasSubmitted(true);
    if (nameError ?? keyError) return;
    copyModel.mutate(
      { targetModelName, kmsKeyArn: toKmsKeyArn(modelKey) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Copying ${model.name} to ${targetModelName}.` });
          onDismiss();
          onCopied?.();
        },
      },
    );
  }

  return (
    <FormModal
      header="Copy model"
      saveLabel="Copy model"
      saving={copyModel.isPending}
      error={dialogFailure(copyModel.error, `Failed to copy ${model.name}`)}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Model name"
          description={`Enter a name for the copy of ${model.name}.`}
          constraintText={MODEL_NAME_CONSTRAINT}
          errorText={hasSubmitted && nameError}
        >
          <Input
            value={targetModelName}
            placeholder="Enter a name here"
            onChange={({ detail }) => setTargetModelName(detail.value)}
          />
        </FormField>
        <ModelKeyField
          value={modelKey}
          onChange={setModelKey}
          errorText={hasSubmitted ? keyError : undefined}
        />
      </SpaceBetween>
    </FormModal>
  );
}
