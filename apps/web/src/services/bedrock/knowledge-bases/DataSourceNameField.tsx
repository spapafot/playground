import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';

import { DATA_SOURCE_NAME_CONSTRAINT } from './knowledge-bases-format';

interface DataSourceNameFieldProps {
  value: string;
  errorText: string | undefined;
  onChange: (name: string) => void;
}

export function DataSourceNameField({ value, errorText, onChange }: DataSourceNameFieldProps) {
  return (
    <FormField
      label="Data source name"
      constraintText={DATA_SOURCE_NAME_CONSTRAINT}
      errorText={errorText}
    >
      <Input
        value={value}
        placeholder="Enter name"
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
