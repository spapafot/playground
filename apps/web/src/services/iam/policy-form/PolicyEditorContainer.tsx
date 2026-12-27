import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { PolicyEditor } from '../components/PolicyEditor';
import type { VisualPolicy } from '../policy-visual/policy-visual-model';
import { VisualPolicyEditor } from '../policy-visual/VisualPolicyEditor';
import type { EditorMode } from './policy-form-model';

interface PolicyEditorContainerProps {
  document: string;
  /** What was edited in the visual editor. Null after an edit of the JSON. */
  draft: VisualPolicy | null;
  errorText?: string;
  /** Held by the page, so the mode survives the review step and a failed create. */
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  onChange: (document: string, draft: VisualPolicy | null) => void;
}

/** The "Policy editor" container: the visual editor or the JSON editor of the same document. */
export function PolicyEditorContainer({
  document,
  draft,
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
        <SpaceBetween size="xs">
          <VisualPolicyEditor
            document={document}
            draft={draft}
            showStatementErrors={errorText !== undefined}
            onChange={onChange}
          />
          {/* Not around the editor: it would mark every field in it as wrong */}
          {errorText && <FormField errorText={errorText} />}
        </SpaceBetween>
      ) : (
        <PolicyEditor
          value={document}
          onChange={(text) => {
            if (text !== document) onChange(text, null);
          }}
          ariaLabel="Policy editor"
          errorText={errorText}
          showCharacterCount
        />
      )}
    </Container>
  );
}
