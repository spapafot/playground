import FormField from '@cloudscape-design/components/form-field';

import { JsonEditor } from '../../../components/JsonEditor';
import { OptionalLabel } from '../components/OptionalLabel';

const EDITOR_HEIGHT_PX = 160;

interface InputTemplateFieldProps {
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
}

/** A template is text with <$.path> placeholders, so it is not checked as JSON. */
export function InputTemplateField({ ariaLabel, value, onChange }: InputTemplateFieldProps) {
  return (
    <FormField
      label={<OptionalLabel>Input template</OptionalLabel>}
      description={
        'Text to send instead of the whole record. <$.body.id> inserts a value of the record, and <aws.pipes.pipe-name> a value of the pipe.'
      }
      stretch
    >
      <JsonEditor
        ariaLabel={ariaLabel}
        language="text"
        value={value}
        height={EDITOR_HEIGHT_PX}
        onChange={onChange}
      />
    </FormField>
  );
}
