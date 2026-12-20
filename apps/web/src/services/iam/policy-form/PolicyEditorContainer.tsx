import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SegmentedControl from '@cloudscape-design/components/segmented-control';

import { PolicyEditor } from '../components/PolicyEditor';
import { VisualPolicyEditor } from '../policy-visual/VisualPolicyEditor';
import type { EditorMode } from './policy-form-model';

interface PolicyEditorContainerProps {
  document: string;
  errorText?: string;
  /** Held by the page, so the mode survives the review step and a failed create. */
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  onChange: (document: string) => void;
}

/** The "Policy editor" container: the visual editor or the JSON editor of the same document. */
export function PolicyEditorContainer({
  document,
  errorText,
  mode,
  onModeChange,
  onChange,
}: PolicyEditorContainerProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <SegmentedControl
              selectedId={mode}
              label="Editor mode"
              options={[
                { id: 'visual', text: 'Visual' },
                { id: 'json', text: 'JSON' },
              ]}
              onChange={({ detail }) => onModeChange(detail.selectedId as EditorMode)}
            />
          }
        >
          Policy editor
        </Header>
      }
    >
      {mode === 'visual' ? (
        <FormField errorText={errorText} stretch>
          <VisualPolicyEditor
            document={document}
            showStatementErrors={errorText !== undefined}
            onChange={onChange}
          />
        </FormField>
      ) : (
        <PolicyEditor
          value={document}
          onChange={onChange}
          ariaLabel="Policy editor"
          errorText={errorText}
          showCharacterCount
        />
      )}
    </Container>
  );
}
