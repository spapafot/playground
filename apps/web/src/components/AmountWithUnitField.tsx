import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import type { ReactNode } from 'react';

import { TIME_UNIT_LABELS, type TimeUnit } from '../utils/duration';

interface SelectableUnit {
  value: TimeUnit;
  options: ReadonlyArray<TimeUnit>;
  onChange: (unit: TimeUnit) => void;
}

interface AmountWithUnitFieldProps {
  label: string;
  description?: string;
  info?: ReactNode;
  constraintText: string;
  errorText?: string;
  amount: string;
  onAmountChange: (amount: string) => void;
  /** A fixed unit label such as "KiB", or a choice of time units. */
  unit: string | SelectableUnit;
}

const HALF_WIDTH_COLUMNS = [{ colspan: 6 }, { colspan: 6 }];

/** A number input with its unit beside it, as used across the SQS forms. */
export function AmountWithUnitField({
  label,
  description,
  info,
  constraintText,
  errorText,
  amount,
  onAmountChange,
  unit,
}: AmountWithUnitFieldProps) {
  return (
    <FormField
      label={label}
      description={description}
      info={info}
      constraintText={constraintText}
      errorText={errorText}
      stretch
    >
      <Grid gridDefinition={HALF_WIDTH_COLUMNS}>
        <Input
          type="number"
          inputMode="numeric"
          value={amount}
          onChange={({ detail }) => onAmountChange(detail.value)}
        />
        {typeof unit === 'string' ? (
          <Box padding={{ top: 'xxs' }}>{unit}</Box>
        ) : (
          <Select
            ariaLabel={`${label} unit`}
            selectedOption={{ value: unit.value, label: TIME_UNIT_LABELS[unit.value] }}
            options={unit.options.map((option) => ({
              value: option,
              label: TIME_UNIT_LABELS[option],
            }))}
            onChange={({ detail }) => unit.onChange(detail.selectedOption.value as TimeUnit)}
          />
        )}
      </Grid>
    </FormField>
  );
}
