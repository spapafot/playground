import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { useState } from 'react';

import { JsonEditor } from '../../../../components/JsonEditor';
import { getJsonErrorText } from '../../../../utils/json';
import { OptionalLabel } from '../OptionalLabel';
import type { SourceFormProps } from './source-form';
import { SourceFormFrame } from './SourceFormFrame';

const SCHEDULE_NAME_PATTERN = /^[.\-_A-Za-z0-9]{1,64}$/;
const EXPRESSION_PATTERN = /^(rate|cron|at)\(.+\)$/;
const ROLE_NOTE =
  'Lambda will create an IAM role that allows EventBridge Scheduler to invoke your Lambda function. All schedules of the function share it.';

export function SchedulerSourceForm({ onSubmit }: SourceFormProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [expression, setExpression] = useState('');
  const [timezone, setTimezone] = useState('');
  const [payload, setPayload] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const isNameValid = SCHEDULE_NAME_PATTERN.test(name);
  const isExpressionValid = EXPRESSION_PATTERN.test(expression.trim());
  const payloadError = getJsonErrorText(payload);

  function submit(): void {
    setIsSubmitted(true);
    if (!isNameValid || !isExpressionValid || payloadError) return;
    const input = {
      source: 'scheduler' as const,
      name,
      description: description || undefined,
      scheduleExpression: expression.trim(),
      timezone: timezone || undefined,
      payload: payload.trim() || undefined,
    };
    onSubmit({ kind: 'push', input }, name);
  }

  return (
    <SourceFormFrame note={ROLE_NOTE} onSubmit={submit}>
      <FormField
        label="Schedule name"
        constraintText="Up to 64 letters, digits, dots, hyphens and underscores."
        errorText={isSubmitted && !isNameValid ? 'Enter a valid schedule name.' : undefined}
      >
        <Input
          value={name}
          ariaLabel="Schedule name"
          onChange={({ detail }) => setName(detail.value)}
        />
      </FormField>
      <FormField label={<OptionalLabel text="Description" />}>
        <Input
          value={description}
          ariaLabel="Description"
          onChange={({ detail }) => setDescription(detail.value)}
        />
      </FormField>
      <FormField
        label="Schedule expression"
        description="When the schedule invokes the function: at an interval, at set times or once."
        constraintText="e.g. rate(5 minutes), cron(0 8 * * ? *), at(2030-01-01T08:00:00)"
        errorText={
          isSubmitted && !isExpressionValid
            ? 'Enter a rate(...), cron(...) or at(...) expression.'
            : undefined
        }
      >
        <Input
          value={expression}
          ariaLabel="Schedule expression"
          onChange={({ detail }) => setExpression(detail.value)}
        />
      </FormField>
      <FormField
        label={<OptionalLabel text="Time zone" />}
        description="The time zone of cron and at expressions, for example Europe/Berlin."
      >
        <Input
          value={timezone}
          ariaLabel="Time zone"
          placeholder="UTC"
          onChange={({ detail }) => setTimezone(detail.value.trim())}
        />
      </FormField>
      <FormField
        label={<OptionalLabel text="Payload" />}
        description="The JSON event that the function receives."
        stretch
      >
        <JsonEditor ariaLabel="Payload" value={payload} validate onChange={setPayload} />
      </FormField>
    </SourceFormFrame>
  );
}
