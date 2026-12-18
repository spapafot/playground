import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';

import type { EditMode } from './object-actions-api';

interface EditModeFieldProps {
  /** What is edited, for example "tags". */
  subject: string;
  value: EditMode;
  onChange: (mode: EditMode) => void;
}

/** With several objects there is no common value to start from, only a way to change it. */
export function EditModeField({ subject, value, onChange }: EditModeFieldProps) {
  return (
    <FormField label="Edit type">
      <RadioGroup
        value={value}
        items={[
          {
            value: 'add',
            label: `Add ${subject}`,
            description: `Existing ${subject} with other keys are kept.`,
          },
          {
            value: 'replace',
            label: `Replace all existing ${subject}`,
            description: `Existing ${subject} are removed from every object.`,
          },
        ]}
        onChange={({ detail }) => onChange(detail.value as EditMode)}
      />
    </FormField>
  );
}
