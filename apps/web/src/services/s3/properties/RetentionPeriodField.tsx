import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId } from 'react';

import { RETENTION_UNIT_LABELS } from '../object-lock-retention';
import type { RetentionUnit } from '../s3-types';

const PERIOD_LABEL = 'Default retention period';
const UNITS = Object.entries(RETENTION_UNIT_LABELS).map(([value, label]) => ({ value, label }));

interface RetentionPeriodFieldProps {
  period: string;
  unit: RetentionUnit;
  errorText?: string;
  onPeriodChange: (period: string) => void;
  onUnitChange: (unit: RetentionUnit) => void;
}

/** A number of days or years. */
export function RetentionPeriodField({
  period,
  unit,
  errorText,
  onPeriodChange,
  onUnitChange,
}: RetentionPeriodFieldProps) {
  // A FormField gives its ID and its label to every control in it, so the unit refuses both
  const unitControlId = useId();
  return (
    <FormField
      label={PERIOD_LABEL}
      constraintText="A whole number up to 36,500 days or 100 years."
      errorText={errorText}
    >
      <SpaceBetween direction="horizontal" size="xs">
        <Input
          type="number"
          inputMode="numeric"
          ariaLabel={PERIOD_LABEL}
          value={period}
          onChange={({ detail }) => onPeriodChange(detail.value)}
        />
        <Select
          controlId={unitControlId}
          ariaLabel={`${PERIOD_LABEL} unit`}
          ariaLabelledby=""
          options={UNITS}
          selectedOption={{ value: unit, label: RETENTION_UNIT_LABELS[unit] }}
          onChange={({ detail }) => onUnitChange(detail.selectedOption.value as RetentionUnit)}
        />
      </SpaceBetween>
    </FormField>
  );
}
