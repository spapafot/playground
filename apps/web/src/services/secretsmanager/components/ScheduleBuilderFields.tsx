import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  DAY_OF_WEEK_OPTIONS,
  type ScheduleBuilder,
  type ScheduleBuilderErrors,
  type ScheduleOption,
  START_DAY_OPTIONS,
  TIME_UNIT_OPTIONS,
  type TimeUnit,
} from '../rotation-schedule';
import './rotation-fields.css';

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

const EVERY_LABELS: Readonly<Record<TimeUnit, string>> = {
  hours: 'Hours',
  days: 'Days',
  weeks: 'Weeks',
  months: 'Months',
};

/** The "Schedule expression builder": the time unit and the fields that it needs. */
export function ScheduleBuilderFields({
  builder,
  errors,
  disabled,
  onChange,
}: ScheduleBuilderFieldsProps) {
  const { timeUnit } = builder;
  const everyLabel = EVERY_LABELS[timeUnit];
  return (
    <SpaceBetween size="l">
      <div className="rotation-schedule-fields">
        <ChoiceField
          label="Time unit"
          value={timeUnit}
          options={TIME_UNIT_OPTIONS}
          disabled={disabled}
          // A number of hours says nothing about weeks, so it starts empty, as in the console
          onChange={(value) => {
            if (value !== timeUnit) onChange({ timeUnit: value as TimeUnit, every: '' });
          }}
        />
        <FormField label={everyLabel} errorText={errors.every}>
          <Input
            type="number"
            inputMode="numeric"
            value={builder.every}
            disabled={disabled}
            ariaLabel={`Every N ${timeUnit}`}
            onChange={({ detail }) => onChange({ every: detail.value })}
          />
        </FormField>
      </div>
      {(timeUnit === 'weeks' || timeUnit === 'months') && (
        <div className="rotation-day-fields">
          {timeUnit === 'months' && (
            <ChoiceField
              label="Start day"
              value={builder.startDay}
              options={START_DAY_OPTIONS}
              disabled={disabled}
              onChange={(startDay) => onChange({ startDay })}
            />
          )}
          <ChoiceField
            label="Day of week"
            value={builder.dayOfWeek}
            options={DAY_OF_WEEK_OPTIONS}
            disabled={disabled}
            onChange={(dayOfWeek) => onChange({ dayOfWeek })}
          />
        </div>
      )}
      {(timeUnit === 'weeks' || timeUnit === 'months') && (
        <FormField
          label={
            <>
              Start time - <i>optional</i>
            </>
          }
          constraintText="Use 24-hour format, UTC+0."
          errorText={errors.startHour}
        >
          <div className="rotation-short-input">
            <Input
              inputMode="numeric"
              value={builder.startHour}
              placeholder="21"
              disabled={disabled}
              onChange={({ detail }) => onChange({ startHour: detail.value.trim() })}
            />
          </div>
        </FormField>
      )}
    </SpaceBetween>
  );
}
