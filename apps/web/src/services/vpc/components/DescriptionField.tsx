import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { OptionalLabel } from './OptionalLabel';

const MAX_DESCRIPTION_LENGTH = 255;
const DESCRIPTION_ERROR = `The description can be up to ${MAX_DESCRIPTION_LENGTH} characters long.`;

export function isDescriptionValid(description: string): boolean {
  return description.trim().length <= MAX_DESCRIPTION_LENGTH;
}

interface DescriptionFieldProps {
  value: string;
  showErrors: boolean;
  onChange: (value: string) => void;
}

export function DescriptionField({ value, showErrors, onChange }: DescriptionFieldProps) {
  return (
    <FormField
      label={<OptionalLabel text="Description" />}
      errorText={showErrors && !isDescriptionValid(value) ? DESCRIPTION_ERROR : undefined}
    >
      <Input value={value} onChange={({ detail }) => onChange(detail.value)} />
    </FormField>
  );
}
