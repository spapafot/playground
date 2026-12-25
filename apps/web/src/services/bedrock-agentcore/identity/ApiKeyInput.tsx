import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';

interface ApiKeyInputProps {
  description: string;
  value: string;
  onChange: (value: string) => void;
  errorText: string | undefined;
}

/** A key is only ever typed in: no page gets a stored one back. */
export function ApiKeyInput({ description, value, onChange, errorText }: ApiKeyInputProps) {
  return (
    <FormField label="API key" description={description} errorText={errorText}>
      <Input
        type="password"
        value={value}
        placeholder="Enter the API key"
        autoComplete={false}
        invalid={Boolean(errorText)}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
