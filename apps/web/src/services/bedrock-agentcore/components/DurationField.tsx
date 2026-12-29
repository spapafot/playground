import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';

import { type DurationValue, SECONDS_PER_UNIT, type TimeUnit } from '../../../utils/duration';
import './duration-field.css';
import { DURATION_UNITS } from './durations';

interface DurationFieldProps {
  label: string;
  description: string;
  value: DurationValue;
  maxSeconds: number;
  /** Names the limit, which it gets in the unit that is chosen, for example "480 minutes". */
  constraintText: (maximum: string) => string;
  errorText: string | null | undefined;
  onChange: (value: DurationValue) => void;
}

/** A time with its unit beside it. */
export function DurationField({
  label,
  description,
  value,
  maxSeconds,
  constraintText,
  errorText,
  onChange,
}: DurationFieldProps) {
  const { amount, unit } = value;
  return (
    <FormField
      label={label}
      description={description}
      constraintText={constraintText(`${maxSeconds / SECONDS_PER_UNIT[unit]} ${unit}`)}
      errorText={errorText}
    >
      <div className="agentcore-duration">
        <div className="agentcore-duration__amount">
          <Input
            type="number"
            inputMode="numeric"
            value={amount}
            invalid={Boolean(errorText)}
            onChange={({ detail }) => onChange({ amount: detail.value, unit })}
          />
        </div>
        <div className="agentcore-duration__unit">
          <Select
            ariaLabel={`${label} unit`}
            selectedOption={{ value: unit, label: unit }}
            options={DURATION_UNITS.map((option) => ({ value: option, label: option }))}
            onChange={({ detail }) =>
              onChange({ amount, unit: detail.selectedOption.value as TimeUnit })
            }
          />
        </div>
      </div>
    </FormField>
  );
}
