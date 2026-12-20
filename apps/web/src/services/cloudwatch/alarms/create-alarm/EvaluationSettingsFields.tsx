import Autosuggest from '@cloudscape-design/components/autosuggest';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  MAX_WARM_UP_MINUTES,
  type AlarmEvaluationValues,
  type EvaluationWindowType,
} from './alarm-evaluation-model';
import type { MetricStepErrors } from './create-alarm-model';

/** The browser's IANA time zones, for the time zone suggestions. */
const TIME_ZONE_OPTIONS = Intl.supportedValuesOf('timeZone').map((zone) => ({ value: zone }));

interface EvaluationSettingsFieldsProps {
  values: AlarmEvaluationValues;
  errors: MetricStepErrors;
  onChange: (changes: Partial<AlarmEvaluationValues>) => void;
}

/**
 * The evaluation window and the warm-up period of a metric alarm (built without a capture, from
 * the console's "Evaluation window" and "Time zone" fields).
 */
export function EvaluationSettingsFields({
  values,
  errors,
  onChange,
}: EvaluationSettingsFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Evaluation window"
        description="Where the boundaries of the evaluated periods fall."
        errorText={errors.evaluationWindow}
      >
        <RadioGroup
          value={values.evaluationWindow}
          ariaLabel="Evaluation window"
          items={[
            {
              value: 'sliding',
              label: 'Sliding window',
              description:
                'The window moves forward with each evaluation. Best for real-time monitoring and Auto Scaling.',
            },
            {
              value: 'wallClock',
              label: 'Wall clock window',
              description:
                'Periods align to the clock: the top of the hour, midnight or the start of the week. Needs a period of 1 minute, 5 minutes, 1 hour, 1 day or 1 week.',
            },
          ]}
          onChange={({ detail }) =>
            onChange({ evaluationWindow: detail.value as EvaluationWindowType })
          }
        />
      </FormField>
      {values.evaluationWindow === 'wallClock' && (
        <FormField
          label={
            <>
              Time zone - <i>optional</i>
            </>
          }
          constraintText="A time zone such as America/New_York, or an offset such as +05:30. UTC when empty."
          errorText={errors.timezone}
        >
          <Autosuggest
            value={values.timezone}
            options={TIME_ZONE_OPTIONS}
            placeholder="UTC"
            ariaLabel="Time zone"
            enteredTextLabel={(value) => `Use: "${value}"`}
            onChange={({ detail }) => onChange({ timezone: detail.value })}
          />
        </FormField>
      )}
      <FormField
        label="Warm-up period"
        description="The alarm stays in Insufficient data and takes no actions until the warm-up ends."
      >
        <Checkbox
          checked={values.warmUp}
          onChange={({ detail }) => onChange({ warmUp: detail.checked })}
        >
          Delay evaluation after the alarm is created or updated
        </Checkbox>
      </FormField>
      {values.warmUp && (
        <FormField
          label="Warm-up duration in minutes"
          constraintText={`From 1 to ${MAX_WARM_UP_MINUTES.toLocaleString('en-US')} minutes.`}
          errorText={errors.warmUp}
        >
          <SpaceBetween size="s">
            <Input
              value={values.warmUpMinutesText}
              inputMode="numeric"
              onChange={({ detail }) => onChange({ warmUpMinutesText: detail.value })}
            />
            <Checkbox
              checked={values.warmUpWaitForFullPeriod}
              description="Otherwise evaluation starts as soon as enough data fills the evaluation window."
              onChange={({ detail }) => onChange({ warmUpWaitForFullPeriod: detail.checked })}
            >
              Wait for the whole warm-up period
            </Checkbox>
          </SpaceBetween>
        </FormField>
      )}
    </SpaceBetween>
  );
}
