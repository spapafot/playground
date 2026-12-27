import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  EVERY_MONTHS_OPTIONS,
  MONTH_DAY_OPTIONS,
  type ScheduleBuilder,
  type ScheduleBuilderErrors,
  type ScheduleOption,
  START_HOUR_OPTIONS,
  TIME_UNIT_OPTIONS,
  type TimeUnit,
  WEEKDAY_OPTIONS,
} from '../rotation-schedule';

interface ChoiceFieldProps {
  label: string;
  value: string;
  options: readonly ScheduleOption[];
  disabled: boolean;
  onChange: (value: string) => void;
}

function ChoiceField({ label, value, options, disabled, onChange }: ChoiceFieldProps) {
  return (
    <FormField label={label}>
      <Select
        selectedOption={options.find((option) => option.value === value) ?? null}
        options={options}
        disabled={disabled}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? value)}
      />
    </FormField>
  );
}

interface ScheduleBuilderFieldsProps {
  builder: ScheduleBuilder;
  errors: ScheduleBuilderErrors;
  disabled: boolean;
  onChange: (changes: Partial<ScheduleBuilder>) => void;
}

/** The "Schedule expression builder": the time unit and the fields that it needs. */
export function ScheduleBuilderFields({
  builder,
  errors,
  disabled,
  onChange,
}: ScheduleBuilderFieldsProps) {
  const { timeUnit } = builder;
  return (
    <SpaceBetween direction="horizontal" size="m">
      <ChoiceField
        label="Time unit"
        value={timeUnit}
        options={TIME_UNIT_OPTIONS}
        disabled={disabled}
        onChange={(value) => onChange({ timeUnit: value as TimeUnit })}
      />
      {(timeUnit === 'hours' || timeUnit === 'days') && (
        <FormField label={timeUnit === 'hours' ? 'Hours' : 'Days'} errorText={errors.every}>
          <Input
            type="number"
            inputMode="numeric"
            value={builder.every}
            disabled={disabled}
            ariaLabel={timeUnit === 'hours' ? 'Every N hours' : 'Every N days'}
            onChange={({ detail }) => onChange({ every: detail.value })}
          />
        </FormField>
      )}
      {timeUnit === 'weeks' && (
        <FormField label="Days of the week" errorText={errors.weekdays}>
          <Multiselect
            selectedOptions={WEEKDAY_OPTIONS.filter(({ value }) =>
              builder.weekdays.includes(value),
            )}
            options={WEEKDAY_OPTIONS}
            placeholder="Choose days"
            disabled={disabled}
            onChange={({ detail }) =>
              onChange({ weekdays: detail.selectedOptions.map(({ value }) => value ?? '') })
            }
          />
        </FormField>
      )}
      {timeUnit === 'months' && (
        <ChoiceField
          label="Months"
          value={builder.everyMonths}
          options={EVERY_MONTHS_OPTIONS}
          disabled={disabled}
          onChange={(everyMonths) => onChange({ everyMonths })}
        />
      )}
      {timeUnit === 'months' && (
        <ChoiceField
          label="Day of the month"
          value={builder.monthDay}
          options={MONTH_DAY_OPTIONS}
          disabled={disabled}
          onChange={(monthDay) => onChange({ monthDay })}
        />
      )}
      {(timeUnit === 'weeks' || timeUnit === 'months') && (
        <ChoiceField
          label="Start time (UTC)"
          value={builder.startHour}
          options={START_HOUR_OPTIONS}
          disabled={disabled}
          onChange={(startHour) => onChange({ startHour })}
        />
      )}
    </SpaceBetween>
  );
}
