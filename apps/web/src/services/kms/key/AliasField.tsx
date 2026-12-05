import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';

const ALIAS_HELP_URL = 'https://docs.aws.amazon.com/kms/latest/developerguide/kms-alias.html';

interface AliasFieldProps {
  value: string;
  errorText: string | null;
  onChange: (value: string) => void;
}

/** The create wizard's captured "Alias" field, shared with Create alias. */
export function AliasField({ value, errorText, onChange }: AliasFieldProps) {
  return (
    <FormField
      label="Alias"
      description={
        <>
          You can change the alias at any time.{' '}
          <Link
            external
            href={ALIAS_HELP_URL}
            ariaLabel="Learn more about using aliases, opens in a new tab"
          >
            Learn more
          </Link>
        </>
      }
      errorText={errorText ?? undefined}
    >
      <Input
        value={value}
        placeholder="Display name for the key"
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
