import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { JsonEditor } from '../../../../components/JsonEditor';
import { EditorModal } from './EditorModal';

const EDITOR_HEIGHT_PX = 420;

interface SourceEditorModalProps {
  header: string;
  description: string;
  initialSource: string;
  submitText: string;
  ariaLabel: string;
  /** Answers the error to show, or null when the source was applied. */
  onSubmit: (source: string) => string | null;
  onDismiss: () => void;
}

/** JSON source of a widget or of the whole dashboard, checked before it replaces the draft. */
export function SourceEditorModal({
  header,
  description,
  initialSource,
  submitText,
  ariaLabel,
  onSubmit,
  onDismiss,
}: SourceEditorModalProps) {
  const [source, setSource] = useState(initialSource);
  const [error, setError] = useState<string | null>(null);

  return (
    <EditorModal
      header={header}
      submitText={submitText}
      size="max"
      onDismiss={onDismiss}
      onSubmit={() => setError(onSubmit(source))}
    >
      <SpaceBetween size="m">
        <Alert type="info">{description}</Alert>
        <JsonEditor
          value={source}
          onChange={(value) => {
            setSource(value);
            setError(null);
          }}
          ariaLabel={ariaLabel}
          height={EDITOR_HEIGHT_PX}
          errorText={error ?? undefined}
        />
      </SpaceBetween>
    </EditorModal>
  );
}
