import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

interface PasswordFieldProps {
  label: string;
  value: string;
  constraintText?: string;
  errorText?: string;
  onChange: (value: string) => void;
}

/** A password input with "Show password", as the console's password fields have. */
export function PasswordField({
  label,
  value,
  constraintText,
  errorText,
  onChange,
}: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false);
  return (
    <SpaceBetween size="xs">
      <FormField label={label} constraintText={constraintText} errorText={errorText}>
        <Input
          type={isVisible ? 'text' : 'password'}
          value={value}
          autoComplete={false}
          onChange={({ detail }) => onChange(detail.value)}
        />
      </FormField>
      <Checkbox checked={isVisible} onChange={({ detail }) => setIsVisible(detail.checked)}>
        Show password
      </Checkbox>
    </SpaceBetween>
  );
}
