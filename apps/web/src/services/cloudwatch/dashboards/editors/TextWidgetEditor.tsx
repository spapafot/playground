import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { MarkdownText } from '../widgets/MarkdownText';
import { EditorModal } from './EditorModal';

const TEXTAREA_ROWS = 14;
export const DEFAULT_MARKDOWN = '# This is a text widget\nWrite text with **Markdown**.';

interface TextWidgetEditorProps {
  initialMarkdown: string;
  isNew: boolean;
  onSubmit: (markdown: string) => void;
  onDismiss: () => void;
}

/** A text widget's Markdown with a live preview (built without a capture). */
export function TextWidgetEditor({
  initialMarkdown,
  isNew,
  onSubmit,
  onDismiss,
}: TextWidgetEditorProps) {
  const [markdown, setMarkdown] = useState(initialMarkdown);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errorText = isSubmitted && markdown.trim() === '' ? 'Enter some text.' : undefined;

  return (
    <EditorModal
      header={isNew ? 'Add text widget' : 'Edit text widget'}
      submitText={isNew ? 'Create widget' : 'Update widget'}
      onDismiss={onDismiss}
      onSubmit={() => {
        setIsSubmitted(true);
        if (markdown.trim() !== '') onSubmit(markdown);
      }}
    >
      <ColumnLayout columns={2}>
        <FormField
          label="Markdown"
          errorText={errorText}
          constraintText="Headings (#), lists (- or 1.), **bold**, `code` and [links](https://example.com)."
        >
          <Textarea
            value={markdown}
            rows={TEXTAREA_ROWS}
            ariaLabel="Markdown"
            onChange={({ detail }) => setMarkdown(detail.value)}
          />
        </FormField>
        <FormField label="Preview">
          <Box padding={{ top: 'xs' }}>
            <MarkdownText markdown={markdown} />
          </Box>
        </FormField>
      </ColumnLayout>
    </EditorModal>
  );
}
