import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SegmentedControl from '@cloudscape-design/components/segmented-control';

import { PolicyEditor } from '../components/PolicyEditor';

const JSON_MODE = 'json';

interface PolicyEditorContainerProps {
  document: string;
  errorText?: string;
  onChange: (document: string) => void;
}

/** The "Policy editor" container; Playground has the JSON mode only, so Visual is disabled. */
export function PolicyEditorContainer({
  document,
  errorText,
  onChange,
}: PolicyEditorContainerProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <SegmentedControl
              selectedId={JSON_MODE}
              label="Editor mode"
              options={[
                { id: 'visual', text: 'Visual', disabled: true },
                { id: JSON_MODE, text: 'JSON' },
              ]}
            />
          }
        >
          Policy editor
        </Header>
      }
    >
      <PolicyEditor
        value={document}
        onChange={onChange}
        ariaLabel="Policy editor"
        errorText={errorText}
        showCharacterCount
      />
    </Container>
  );
}
