import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import { useState } from 'react';

import { PolicyEditor } from '../components/PolicyEditor';
import { VisualPolicyEditor } from '../policy-visual/VisualPolicyEditor';

type EditorMode = 'visual' | 'json';

interface PolicyEditorContainerProps {
  document: string;
  errorText?: string;
  onChange: (document: string) => void;
}

/** The "Policy editor" container: the visual editor or the JSON editor of the same document. */
export function PolicyEditorContainer({
  document,
  errorText,
  onChange,
}: PolicyEditorContainerProps) {
  // A document the API refused opens in JSON, where its message points at the text
  const [mode, setMode] = useState<EditorMode>(errorText ? 'json' : 'visual');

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
              onChange={({ detail }) => setMode(detail.selectedId as EditorMode)}
            />
          }
        >
          Policy editor
        </Header>
      }
    >
      {mode === 'visual' ? (
        <FormField errorText={errorText} stretch>
          <VisualPolicyEditor document={document} onChange={onChange} />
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
