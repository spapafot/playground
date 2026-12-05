import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

interface PasswordFieldProps {
  value: string;
  errorText?: string;
  onChange: (value: string) => void;
}

/** "Password" with the console's "Show password" checkbox, which switches the input type. */
export function PasswordField({ value, errorText, onChange }: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false);
  return (
    <SpaceBetween size="xs">
      <FormField label="Password" errorText={errorText}>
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
