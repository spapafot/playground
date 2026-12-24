import DatePicker from '@cloudscape-design/components/date-picker';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TimeInput from '@cloudscape-design/components/time-input';
import { useId, type ReactNode } from 'react';

import { DATE_LOCALE } from '../utils/date-locale';
import type { DateTimeValue } from './date-time-value';

interface DateTimeFieldProps {
  /** For example "Start date and time". The inputs are named after it. */
  label: string;
  value: DateTimeValue;
  onChange: (value: DateTimeValue) => void;
  description?: ReactNode;
  /** Says which time zone the value is in. */
  constraintText?: ReactNode;
  errorText?: string | null;
}

export function DateTimeField({
  label,
  value,
  onChange,
  description,
  constraintText,
  errorText,
}: DateTimeFieldProps) {
  // A FormField gives its ID and its label to every control in it, so the time gets its own ID here
  // and both controls refuse the label: "Start: date" and "Start: time" instead of twice "Start"
  const timeControlId = useId();
  return (
    <FormField
      label={label}
      description={description}
      constraintText={constraintText}
      errorText={errorText}
    >
      <SpaceBetween direction="horizontal" size="xs">
        <DatePicker
          locale={DATE_LOCALE}
          value={value.date}
          placeholder="YYYY/MM/DD"
          ariaLabel={`${label}: date`}
          ariaLabelledby=""
          openCalendarAriaLabel={(selected) =>
            `Choose a date for ${label}${selected ? `, selected date is ${selected}` : ''}`
          }
          onChange={({ detail }) => onChange({ ...value, date: detail.value })}
        />
        <TimeInput
          controlId={timeControlId}
          value={value.time}
          format="hh:mm:ss"
          placeholder="hh:mm:ss"
          ariaLabel={`${label}: time`}
          ariaLabelledby=""
          onChange={({ detail }) => onChange({ ...value, time: detail.value })}
        />
      </SpaceBetween>
    </FormField>
  );
}
