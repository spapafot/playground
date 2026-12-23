import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';

import { JsonEditor } from '../../components/JsonEditor';

interface PolicyEditorModalProps {
  title: string;
  /** Names the editor for screen readers, such as "Repository policy". */
  editorLabel: string;
  initialText: string;
  isSaving: boolean;
  /** Why the text cannot be saved, or null. */
  validate: (text: string) => string | null;
  onSave: (text: string) => void;
  onDismiss: () => void;
  /** Stands above the editor. */
  notice?: ReactNode;
}

/** A policy document in the JSON editor. Mount it only while it is open. */
export function PolicyEditorModal({
  title,
  editorLabel,
  initialText,
  isSaving,
  validate,
  onSave,
  onDismiss,
  notice,
}: PolicyEditorModalProps) {
  const [text, setText] = useState(initialText);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const error = hasSubmitted ? validate(text) : null;

  function save(): void {
    setHasSubmitted(true);
    if (validate(text) === null) onSave(text);
  }

  return (
    <Modal
      visible
      size="large"
      header={title}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={isSaving} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        {notice}
        <JsonEditor
          value={text}
          onChange={setText}
          ariaLabel={editorLabel}
          errorText={error ?? undefined}
        />
      </SpaceBetween>
    </Modal>
  );
}
