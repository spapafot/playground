import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import type { ReactNode } from 'react';

import type { NameChoiceOption, NameChoicePart, NameChoiceValues } from './name-choice';

interface NameChoiceFieldProps {
  part: NameChoicePart;
  description: string;
  options: readonly NameChoiceOption[];
  values: NameChoiceValues;
  error?: string;
  warning?: ReactNode;
  onChange: (values: NameChoiceValues) => void;
}

/** Which headers, query strings or cookies: none, all, or those of a list. */
export function NameChoiceField({
  part,
  description,
  options,
  values,
  error,
  warning,
  onChange,
}: NameChoiceFieldProps) {
  const selected = options.find((option) => option.value === values.behavior);
  return (
    <SpaceBetween size="xs">
      <FormField label={part.label} description={description}>
        <Select
          selectedOption={selected ?? { value: values.behavior }}
          options={options.map(({ value, label }) => ({ value, label }))}
          ariaLabel={part.label}
          onChange={({ detail }) =>
            onChange({ ...values, behavior: detail.selectedOption.value ?? values.behavior })
          }
        />
      </FormField>
      {selected?.takesNames && (
        <FormField
          label={`${part.singular.charAt(0).toUpperCase()}${part.singular.slice(1)} names`}
          description="Enter one in each line."
          errorText={error}
          warningText={warning}
        >
          <Textarea
            value={values.names}
            rows={3}
            placeholder={part.placeholder}
            onChange={({ detail }) => onChange({ ...values, names: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
