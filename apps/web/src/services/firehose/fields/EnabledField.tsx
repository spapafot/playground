import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import type { ReactNode } from 'react';

import { ENABLED, NOT_ENABLED } from '../firehose-format';

interface EnabledFieldProps {
  label: string;
  info?: ReactNode;
  description?: string;
  value: boolean;
  /** For a choice that is fixed: why the other one is not possible. */
  fixedReason?: string;
  onChange: (isEnabled: boolean) => void;
}

/** The console's choice between "Not enabled" and "Enabled". */
export function EnabledField({
  label,
  info,
  description,
  value,
  fixedReason,
  onChange,
}: EnabledFieldProps) {
  const choices = [
    { isEnabled: false, label: NOT_ENABLED },
    { isEnabled: true, label: ENABLED },
  ];
  return (
    <FormField label={label} info={info} description={description} stretch>
      <RadioGroup
        value={String(value)}
        items={choices.map((choice) => ({
          value: String(choice.isEnabled),
          label: choice.label,
          disabled: fixedReason !== undefined && choice.isEnabled !== value,
          description: choice.isEnabled === value ? undefined : fixedReason,
        }))}
        onChange={({ detail }) => onChange(detail.value === 'true')}
      />
    </FormField>
  );
}
