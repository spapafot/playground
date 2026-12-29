import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

interface TextListEditorProps {
  values: readonly string[];
  /** Names one entry for screen readers, for example "Label". */
  itemLabel: string;
  emptyText: string;
  addLabel: string;
  placeholder?: string;
  /** The console shows some of these buttons as links. */
  addVariant?: 'inline-link' | 'normal';
  /** The console has a plus sign on some of them. */
  hasAddIcon?: boolean;
  /** By the position of the entry. */
  errors?: readonly (string | undefined)[];
  onChange: (values: string[]) => void;
}

/** A list of short texts, each in its own field, such as token domains or labels. */
export function TextListEditor({
  values,
  itemLabel,
  emptyText,
  addLabel,
  placeholder,
  addVariant = 'normal',
  hasAddIcon = false,
  errors = [],
  onChange,
}: TextListEditorProps) {
  return (
    <SpaceBetween size="xs">
      {values.length === 0 && <Box color="text-status-inactive">{emptyText}</Box>}
      {values.map((value, index) => (
        // The entries have no identity but their position
        <FormField
          key={index}
          errorText={errors[index]}
          secondaryControl={
            <Button
              formAction="none"
              ariaLabel={`Remove ${itemLabel} ${index + 1}`}
              onClick={() => onChange(values.filter((_value, other) => other !== index))}
            >
              Remove
            </Button>
          }
        >
          <Input
            value={value}
            placeholder={placeholder}
            ariaLabel={`${itemLabel} ${index + 1}`}
            onChange={({ detail }) =>
              onChange(values.map((current, other) => (other === index ? detail.value : current)))
            }
          />
        </FormField>
      ))}
      <Button
        iconName={hasAddIcon ? 'add-plus' : undefined}
        variant={addVariant}
        formAction="none"
        onClick={() => onChange([...values, ''])}
      >
        {addLabel}
      </Button>
    </SpaceBetween>
  );
}
