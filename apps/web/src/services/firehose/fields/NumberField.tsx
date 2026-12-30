import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import './number-field.css';

interface NumberFieldProps {
  label: string;
  description?: string;
  /** "MB", "MiB" or "seconds". */
  unit: string;
  range: { min: number; max: number };
  recommended?: string;
  value: string;
  errorText?: string;
  /** The step of the arrow buttons, for a number with decimals. */
  step?: number;
  onChange: (value: string) => void;
}

export function NumberField({
  label,
  description,
  unit,
  range,
  recommended,
  value,
  errorText,
  step,
  onChange,
}: NumberFieldProps) {
  const limits = `Minimum: ${range.min} ${unit}, maximum: ${range.max} ${unit}.`;
  return (
    <FormField
      label={label}
      description={description}
      constraintText={recommended ? `${limits} Recommended: ${recommended} ${unit}.` : limits}
      errorText={errorText}
      stretch
    >
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <div className="firehose-number-field">
          <Input
            type="number"
            inputMode={step === undefined ? 'numeric' : 'decimal'}
            step={step}
            value={value}
            onChange={({ detail }) => onChange(detail.value)}
          />
        </div>
        <Box>{unit}</Box>
      </SpaceBetween>
    </FormField>
  );
}
