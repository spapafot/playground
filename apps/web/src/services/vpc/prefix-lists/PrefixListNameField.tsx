import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';

interface PrefixListNameFieldProps {
  name: string;
  errorText?: string;
  onChange: (name: string) => void;
}

export function PrefixListNameField({ name, errorText, onChange }: PrefixListNameFieldProps) {
  return (
    <FormField
      label="Prefix list name"
      description="Up to 255 characters. It cannot start with com.amazonaws."
      errorText={errorText}
    >
      <Input
        value={name}
        placeholder="my-prefix-list"
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
