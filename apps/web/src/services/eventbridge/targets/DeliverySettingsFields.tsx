import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId } from 'react';

import type { DeliverySettingsDraft, DeliverySettingsErrors } from './delivery-settings';
import { DeadLetterQueueFields } from './DeadLetterQueueFields';

interface DeliverySettingsFieldsProps {
  value: DeliverySettingsDraft;
  errors: DeliverySettingsErrors;
  onChange: (value: DeliverySettingsDraft) => void;
  deadLetterQueueDescription: string;
}

/** The console's "Retry policy and dead-letter queue" fields. */
export function DeliverySettingsFields({
  value,
  errors,
  onChange,
  deadLetterQueueDescription,
}: DeliverySettingsFieldsProps) {
  // A FormField gives its ID to every control in it
  const ageMinutesId = useId();
  return (
    <SpaceBetween size="l">
      <FormField
        label="Maximum age of event"
        description="The time to keep an event that could not be delivered."
        constraintText="From 1 minute to 24 hours."
        errorText={errors.age}
      >
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          <Input
            type="number"
            inputMode="numeric"
            ariaLabel="Maximum age of event: hours"
            ariaLabelledby=""
            value={value.ageHours}
            onChange={({ detail }) => onChange({ ...value, ageHours: detail.value })}
          />
          <span>hours</span>
          <Input
            type="number"
            inputMode="numeric"
            controlId={ageMinutesId}
            ariaLabel="Maximum age of event: minutes"
            ariaLabelledby=""
            value={value.ageMinutes}
            onChange={({ detail }) => onChange({ ...value, ageMinutes: detail.value })}
          />
          <span>minutes</span>
        </SpaceBetween>
      </FormField>
      <FormField
        label="Retry attempts"
        description="The most times to try again when the target returns an error."
        constraintText="From 0 to 185."
        errorText={errors.retryAttempts}
      >
        <Input
          type="number"
          inputMode="numeric"
          value={value.retryAttempts}
          onChange={({ detail }) => onChange({ ...value, retryAttempts: detail.value })}
        />
      </FormField>
      <DeadLetterQueueFields
        value={value}
        errorText={errors.deadLetterQueueArn}
        queueDescription={deadLetterQueueDescription}
        onChange={(changes) => onChange({ ...value, ...changes })}
      />
    </SpaceBetween>
  );
}
