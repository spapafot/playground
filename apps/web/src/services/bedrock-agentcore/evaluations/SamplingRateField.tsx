import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Slider from '@cloudscape-design/components/slider';

import { sliderValue } from '../../bedrock/components/slider-value';
import { MAX_SAMPLING_PERCENTAGE, MIN_SAMPLING_PERCENTAGE } from './configuration-form';
import './evaluations.css';

/** The slider moves in hundredths of a percent, as whole steps. */
const STEPS_PER_PERCENT = 100;

interface SamplingRateFieldProps {
  value: string;
  errorText: string | null | undefined;
  onChange: (value: string) => void;
}

/** "Sampling rate": a slider and the exact number beside it. */
export function SamplingRateField({ value, errorText, onChange }: SamplingRateFieldProps) {
  const percentage = sliderValue(value, MIN_SAMPLING_PERCENTAGE, MAX_SAMPLING_PERCENTAGE);
  return (
    <FormField
      label="Sampling rate"
      description="Define the percentage of traces from the data source that this evaluation will operate on"
      errorText={errorText}
    >
      <div className="evaluation-sampling">
        <div className="evaluation-sampling__slider">
          <Slider
            ariaLabel="Sampling rate slider"
            value={Math.round(percentage * STEPS_PER_PERCENT)}
            min={MIN_SAMPLING_PERCENTAGE * STEPS_PER_PERCENT}
            max={MAX_SAMPLING_PERCENTAGE * STEPS_PER_PERCENT}
            step={1}
            valueFormatter={(steps) => `${steps / STEPS_PER_PERCENT}%`}
            onChange={({ detail }) => onChange(String(detail.value / STEPS_PER_PERCENT))}
          />
        </div>
        <div className="evaluation-number">
          <Input
            value={value}
            ariaLabel="Sampling rate"
            inputMode="decimal"
            invalid={Boolean(errorText)}
            onChange={({ detail }) => onChange(detail.value)}
          />
        </div>
        <span className="evaluation-unit">%</span>
      </div>
    </FormField>
  );
}
