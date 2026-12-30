import FormField from '@cloudscape-design/components/form-field';
import Textarea from '@cloudscape-design/components/textarea';

interface PrefixFieldProps {
  label: string;
  isOptional?: boolean;
  description: string;
  constraintText?: string;
  placeholder?: string;
  value: string;
  errorText?: string;
  onChange: (prefix: string) => void;
}

/** A prefix is one line, but one with expressions can be long. */
export function PrefixField({
  label,
  isOptional = true,
  description,
  constraintText,
  placeholder = 'Enter a prefix',
  value,
  errorText,
  onChange,
}: PrefixFieldProps) {
  return (
    <FormField
      label={
        isOptional ? (
          <>
            {label} - <i>optional</i>
          </>
        ) : (
          label
        )
      }
      description={description}
      constraintText={constraintText}
      errorText={errorText}
    >
      <Textarea
        value={value}
        placeholder={placeholder}
        rows={2}
        spellcheck={false}
        onChange={({ detail }) => onChange(detail.value.replace(/[\r\n]+/g, ''))}
      />
    </FormField>
  );
}
