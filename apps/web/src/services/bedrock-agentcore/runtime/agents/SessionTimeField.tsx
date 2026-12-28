import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';

import { type DurationValue, SECONDS_PER_UNIT, type TimeUnit } from '../../../../utils/duration';
import { LIFECYCLE_UNITS, MAX_LIFECYCLE_SECONDS } from './agent-form';
import './agent-form.css';

interface SessionTimeFieldProps {
  label: string;
  description: string;
  value: DurationValue;
  errorText: string | null | undefined;
  onChange: (value: DurationValue) => void;
}

/** A time with its unit beside it. The limit is named in the unit that is chosen. */
export function SessionTimeField({
  label,
  description,
  value,
  errorText,
  onChange,
}: SessionTimeFieldProps) {
  const { amount, unit } = value;
  return (
    <FormField
      label={label}
      description={description}
      constraintText={`Enter a valid duration up to ${MAX_LIFECYCLE_SECONDS / SECONDS_PER_UNIT[unit]} ${unit}.`}
      errorText={errorText}
    >
      <div className="agent-session-time">
        <div className="agent-session-time__amount">
          <Input
            type="number"
            inputMode="numeric"
            value={amount}
            invalid={Boolean(errorText)}
            onChange={({ detail }) => onChange({ amount: detail.value, unit })}
          />
        </div>
        <div className="agent-session-time__unit">
          <Select
            ariaLabel={`${label} unit`}
            selectedOption={{ value: unit, label: unit }}
            options={LIFECYCLE_UNITS.map((option) => ({ value: option, label: option }))}
            onChange={({ detail }) =>
              onChange({ amount, unit: detail.selectedOption.value as TimeUnit })
            }
          />
        </div>
      </div>
    </FormField>
  );
}
