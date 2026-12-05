import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { TagMap } from '../s3-types';

interface AddTagModalProps {
  existingTags: TagMap;
  isSaving: boolean;
  onDismiss: () => void;
  onSave: (key: string, value: string) => void;
}

function validateKey(key: string, existingTags: TagMap): string | null {
  if (!key) {
    return 'Enter a tag key.';
  }
  if (Object.hasOwn(existingTags, key)) {
    return 'A tag with this key already exists.';
  }
  return null;
}

export function AddTagModal({ existingTags, isSaving, onDismiss, onSave }: AddTagModalProps) {
  const [tagKey, setTagKey] = useState('');
  const [tagValue, setTagValue] = useState('');
  const [keyError, setKeyError] = useState<string | null>(null);

  function save(): void {
    const trimmedKey = tagKey.trim();
    const error = validateKey(trimmedKey, existingTags);
    setKeyError(error);
    if (!error) {
      onSave(trimmedKey, tagValue);
    }
  }

  return (
    <Modal
      visible
      header="Add new tag"
      closeAriaLabel="Close"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={isSaving} onClick={save}>
              Add tag
            </Button>
          </SpaceBetween>
        </Box>
      }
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
    </Modal>
  );
}
