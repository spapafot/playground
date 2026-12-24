import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormModal } from '../../../components/FormModal';
import type { FailureMessage } from '../../../shell/notifications';
import { validateTags, type TagDraft } from '../../../utils/tags';
import type { TagMap } from '../s3-types';

interface AddTagModalProps {
  existingTags: TagMap;
  isSaving: boolean;
  error: FailureMessage | undefined;
  onDismiss: () => void;
  onSave: (key: string, value: string) => void;
}

function validateKey(tag: TagDraft, existingTags: TagMap): string | null {
  const { key } = tag;
  if (Object.hasOwn(existingTags, key)) {
    return 'A tag with this key already exists.';
  }
  return validateTags([tag])[0] ?? null;
}

export function AddTagModal({
  existingTags,
  isSaving,
  error,
  onDismiss,
  onSave,
}: AddTagModalProps) {
  const [tagKey, setTagKey] = useState('');
  const [tagValue, setTagValue] = useState('');
  const [keyError, setKeyError] = useState<string | null>(null);

  function save(): void {
    const trimmedKey = tagKey.trim();
    const nextKeyError = validateKey({ key: trimmedKey, value: tagValue }, existingTags);
    setKeyError(nextKeyError);
    if (!nextKeyError) {
      onSave(trimmedKey, tagValue);
    }
  }

  return (
    <FormModal
      size="medium"
      header="Add new tag"
      saveLabel="Add tag"
      saving={isSaving}
      error={error}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <FormField label="Key" errorText={keyError}>
          <Input
            value={tagKey}
            placeholder="Enter key"
            onChange={({ detail }) => setTagKey(detail.value)}
          />
        </FormField>
        <FormField label="Value - optional">
          <Input
            value={tagValue}
            placeholder="Enter value"
            onChange={({ detail }) => setTagValue(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
