import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { DeliverySettingsDraft, DeliverySettingsErrors } from './delivery-settings';
import { TargetResourceField } from './TargetResourceField';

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
            value={value.ageHours}
            onChange={({ detail }) => onChange({ ...value, ageHours: detail.value })}
          />
          <span>hours</span>
          <Input
            type="number"
            inputMode="numeric"
            ariaLabel="Maximum age of event: minutes"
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
      <FormField
        label="Dead-letter queue (DLQ)"
        description="A standard Amazon SQS queue that keeps the events that could not be delivered."
      >
        <RadioGroup
          value={value.usesDeadLetterQueue ? 'queue' : 'none'}
          items={[
            { value: 'none', label: 'None' },
            { value: 'queue', label: 'Select an Amazon SQS queue as a DLQ' },
          ]}
          onChange={({ detail }) =>
            onChange({ ...value, usesDeadLetterQueue: detail.value === 'queue' })
          }
        />
      </FormField>
      {value.usesDeadLetterQueue && (
        <TargetResourceField
          kind="sqs"
          label="Dead-letter queue"
          description={deadLetterQueueDescription}
          value={value.deadLetterQueueArn}
          errorText={errors.deadLetterQueueArn}
          onChange={(deadLetterQueueArn) => onChange({ ...value, deadLetterQueueArn })}
        />
      )}
    </SpaceBetween>
  );
}
