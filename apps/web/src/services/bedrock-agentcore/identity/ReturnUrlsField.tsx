import FormField from '@cloudscape-design/components/form-field';
import Textarea from '@cloudscape-design/components/textarea';

const ROWS = 4;

interface ReturnUrlsFieldProps {
  value: string;
  onChange: (value: string) => void;
  errorText: string | undefined;
}

export function ReturnUrlsField({ value, onChange, errorText }: ReturnUrlsFieldProps) {
  return (
    <FormField
      label={
        <>
          Allowed OAuth2 return URLs - <i>optional</i>
        </>
      }
      description="Where an OAuth provider may send the user after the user gave consent."
      constraintText="Enter one per line."
      errorText={errorText}
    >
      <Textarea
        value={value}
        rows={ROWS}
        placeholder="https://example.com/callback"
        invalid={Boolean(errorText)}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
