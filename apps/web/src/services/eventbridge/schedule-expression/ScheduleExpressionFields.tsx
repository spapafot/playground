import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import { useId } from 'react';

import type { CronFields, Rate, RateUnit } from './schedule-expression';

const RATE_UNIT_OPTIONS: Array<{ value: RateUnit; label: string }> = [
  { value: 'minutes', label: 'minutes' },
  { value: 'hours', label: 'hours' },
  { value: 'days', label: 'days' },
];

const CRON_FIELDS: Array<{ field: keyof CronFields; label: string }> = [
  { field: 'minutes', label: 'Minutes' },
  { field: 'hours', label: 'Hours' },
  { field: 'dayOfMonth', label: 'Day of month' },
  { field: 'month', label: 'Month' },
  { field: 'dayOfWeek', label: 'Day of the week' },
  { field: 'year', label: 'Year' },
];

const RATE_VALUE_COLUMNS = 4;
const RATE_UNIT_COLUMNS = 4;
const MIN_CRON_FIELD_WIDTH_PX = 110;

interface RateFieldProps {
  rate: Rate;
  errorText?: string;
  onChange: (rate: Rate) => void;
}

export function RateField({ rate, errorText, onChange }: RateFieldProps) {
  // A FormField gives its ID to every control in it
  const unitId = useId();
  return (
    <FormField label="Rate expression" errorText={errorText} stretch>
      <Grid gridDefinition={[{ colspan: RATE_VALUE_COLUMNS }, { colspan: RATE_UNIT_COLUMNS }]}>
        <Input
          type="number"
          inputMode="numeric"
          ariaLabel="Rate value"
          ariaLabelledby=""
          value={rate.value}
          onChange={({ detail }) => onChange({ ...rate, value: detail.value })}
        />
        <Select
          controlId={unitId}
          ariaLabel="Rate unit"
          ariaLabelledby=""
          selectedOption={RATE_UNIT_OPTIONS.find((option) => option.value === rate.unit) ?? null}
          options={RATE_UNIT_OPTIONS}
          onChange={({ detail }) =>
            onChange({ ...rate, unit: (detail.selectedOption.value ?? 'minutes') as RateUnit })
          }
        />
      </Grid>
    </FormField>
  );
}

interface CronFieldProps {
  cron: CronFields;
  errorText?: string;
  onChange: (cron: CronFields) => void;
}

export function CronField({ cron, errorText, onChange }: CronFieldProps) {
  return (
    <FormField
      label="Cron expression"
      constraintText="Exactly one of Day of month and Day of the week must be ?."
      errorText={errorText}
      stretch
    >
      <ColumnLayout columns={CRON_FIELDS.length} minColumnWidth={MIN_CRON_FIELD_WIDTH_PX}>
        {CRON_FIELDS.map(({ field, label }) => (
          <FormField key={field} label={label}>
            <Input
              value={cron[field]}
              onChange={({ detail }) => onChange({ ...cron, [field]: detail.value })}
            />
          </FormField>
        ))}
      </ColumnLayout>
    </FormField>
  );
}
