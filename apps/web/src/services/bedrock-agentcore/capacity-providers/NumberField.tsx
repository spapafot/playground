import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';

import { OptionalLabel } from '../components/OptionalLabel';

interface NumberFieldProps {
  label: string;
  description?: string;
  constraintText: string;
  value: string;
  errorText: string | null | undefined;
  onChange: (value: string) => void;
}

/** A number that can stay empty, for the default of the service. */
export function NumberField({
  label,
  description,
  constraintText,
  value,
  errorText,
  onChange,
}: NumberFieldProps) {
  return (
    <FormField
      label={<OptionalLabel>{label}</OptionalLabel>}
      description={description}
      constraintText={constraintText}
      errorText={errorText}
    >
      <Input
        value={value}
        inputMode="numeric"
        onChange={({ detail }) => onChange(detail.value.trim())}
      />
    </FormField>
  );
}
