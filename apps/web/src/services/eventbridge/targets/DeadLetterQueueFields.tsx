import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TargetResourceField } from './TargetResourceField';

export interface DeadLetterQueueDraft {
  usesDeadLetterQueue: boolean;
  deadLetterQueueArn: string;
}

interface DeadLetterQueueFieldsProps {
  value: DeadLetterQueueDraft;
  errorText?: string;
  /** Says how the queue's policy changes. */
  queueDescription: string;
  onChange: (changes: DeadLetterQueueDraft) => void;
}

/** "None" or "Select an Amazon SQS queue as a DLQ", and then the queue. */
export function DeadLetterQueueFields({
  value,
  errorText,
  queueDescription,
  onChange,
}: DeadLetterQueueFieldsProps) {
  const { usesDeadLetterQueue, deadLetterQueueArn } = value;
  return (
    <SpaceBetween size="l">
      <FormField
        label="Dead-letter queue (DLQ)"
        description="A standard Amazon SQS queue that keeps the events that could not be delivered."
      >
        <RadioGroup
          value={usesDeadLetterQueue ? 'queue' : 'none'}
          items={[
            { value: 'none', label: 'None' },
            { value: 'queue', label: 'Select an Amazon SQS queue as a DLQ' },
          ]}
          onChange={({ detail }) =>
            onChange({ usesDeadLetterQueue: detail.value === 'queue', deadLetterQueueArn })
          }
        />
      </FormField>
      {usesDeadLetterQueue && (
        <TargetResourceField
          kind="sqs"
          label="Dead-letter queue"
          description={queueDescription}
          value={deadLetterQueueArn}
          errorText={errorText}
          onChange={(arn) => onChange({ usesDeadLetterQueue, deadLetterQueueArn: arn })}
        />
      )}
    </SpaceBetween>
  );
}
