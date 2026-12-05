import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';

interface ConfirmationContainerProps {
  /** The question in the container header, for example "Permanently delete objects?". */
  title: string;
  /** Instruction above the input. */
  label: string;
  /** The text the user has to type; also the placeholder. */
  expectedText: string;
  value: string;
  onChange: (value: string) => void;
}

export function isConfirmed(typedText: string, expectedText: string): boolean {
  return typedText.trim() === expectedText;
}

/** The console's typed confirmation on full-page destructive forms. */
export function ConfirmationContainer({
  title,
  label,
  expectedText,
  value,
  onChange,
}: ConfirmationContainerProps) {
  return (
    <Container header={<Header variant="h2">{title}</Header>}>
      <FormField label={label}>
        <Input
          value={value}
          placeholder={expectedText}
          ariaRequired
          autoComplete={false}
          spellcheck={false}
          onChange={({ detail }) => onChange(detail.value)}
        />
      </FormField>
    </Container>
  );
}
