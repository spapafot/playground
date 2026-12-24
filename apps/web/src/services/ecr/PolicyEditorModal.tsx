import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';

import { FormModal } from '../../components/FormModal';
import { JsonEditor } from '../../components/JsonEditor';
import type { FailureMessage } from '../../shell/notifications';

interface PolicyEditorModalProps {
  title: string;
  /** Names the editor for screen readers, such as "Repository policy". */
  editorLabel: string;
  initialText: string;
  isSaving: boolean;
  /** Why the last save failed. */
  error: FailureMessage | undefined;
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
  error,
  validate,
  onSave,
  onDismiss,
  notice,
}: PolicyEditorModalProps) {
  const [text, setText] = useState(initialText);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const textError = hasSubmitted ? validate(text) : null;

  function save(): void {
    setHasSubmitted(true);
    if (validate(text) === null) onSave(text);
  }

  return (
    <FormModal
      size="large"
      header={title}
      saveLabel="Save"
      saving={isSaving}
      error={error}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {notice}
        <JsonEditor
          value={text}
          onChange={setText}
          ariaLabel={editorLabel}
          errorText={textError ?? undefined}
        />
      </SpaceBetween>
    </FormModal>
  );
}
