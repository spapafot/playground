import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { PrefixChoice } from './registry-prefix';

const SPECIFIC_VALUE = 'specific';
const ROOT_VALUE = 'root';

interface PrefixChoiceFieldProps {
  label: string;
  description: string;
  specificLabel: string;
  rootLabel: string;
  rootDescription: string;
  prefixLabel: string;
  prefixConstraint: string;
  placeholder: string;
  value: PrefixChoice;
  error: string | null;
  onChange: (value: PrefixChoice) => void;
}

/** "A specific prefix" with its field, or no prefix. */
export function PrefixChoiceField({
  label,
  description,
  specificLabel,
  rootLabel,
  rootDescription,
  prefixLabel,
  prefixConstraint,
  placeholder,
  value,
  error,
  onChange,
}: PrefixChoiceFieldProps) {
  return (
    <SpaceBetween size="s">
      <FormField label={label} description={description}>
        <RadioGroup
          value={value.isRoot ? ROOT_VALUE : SPECIFIC_VALUE}
          onChange={({ detail }) => onChange({ ...value, isRoot: detail.value === ROOT_VALUE })}
          items={[
            { value: SPECIFIC_VALUE, label: specificLabel },
            { value: ROOT_VALUE, label: rootLabel, description: rootDescription },
          ]}
        />
      </FormField>
      {!value.isRoot && (
        <FormField
          label={prefixLabel}
          constraintText={prefixConstraint}
          errorText={error ?? undefined}
        >
          <Input
            value={value.prefix}
            placeholder={placeholder}
            onChange={({ detail }) => onChange({ ...value, prefix: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
