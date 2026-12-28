import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import Slider from '@cloudscape-design/components/slider';

import { sliderValue } from './slider-value';

/** Sliders of a probability move in hundredths. */
export const HUNDREDTHS = 100;
/** Where a slider for tokens ends. The field beside it takes more. */
export const MAX_SLIDER_TOKENS = 10_000;

interface SliderNumberFieldProps {
  label: string;
  description?: string;
  value: string;
  min: number;
  /** Where the slider ends. The field may take more, for example a larger number of tokens. */
  max: number;
  /** 100 for a slider that moves in hundredths, 1 for whole numbers. */
  stepsPerUnit: number;
  errorText?: string;
  onChange: (value: string) => void;
}

/** A number as the console shows it: a slider and the exact value beside it. */
export function SliderNumberField({
  label,
  description,
  value,
  min,
  max,
  stepsPerUnit,
  errorText,
  onChange,
}: SliderNumberFieldProps) {
  return (
    <FormField label={label} description={description} errorText={errorText}>
      <Grid gridDefinition={[{ colspan: 8 }, { colspan: 4 }]}>
        {/* Whole steps: a step of 0.01 makes Cloudscape warn that 0.7 is no multiple */}
        <Slider
          value={Math.round(sliderValue(value, min, max) * stepsPerUnit)}
          min={min * stepsPerUnit}
          max={max * stepsPerUnit}
          step={1}
          valueFormatter={(steps) => String(steps / stepsPerUnit)}
          ariaLabel={`${label} slider`}
          onChange={({ detail }) => onChange(String(detail.value / stepsPerUnit))}
        />
        <Input
          type="number"
          inputMode="decimal"
          value={value}
          ariaLabel={label}
          invalid={errorText !== undefined}
          onChange={({ detail }) => onChange(detail.value)}
        />
      </Grid>
    </FormField>
  );
}
