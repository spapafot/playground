import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';

import type { DurableDraft, DurableErrors } from './durable-form';

interface DurableFieldsProps {
  value: DurableDraft;
  errors: DurableErrors;
  onChange: (value: DurableDraft) => void;
}

export function DurableFields({ value, errors, onChange }: DurableFieldsProps) {
  return (
    <ColumnLayout columns={2}>
      <FormField
        label="Execution timeout (minutes)"
        description="The longest time a durable execution can take, waits included."
        constraintText="Up to 366 days (527040 minutes)."
        errorText={errors.timeoutMinutes}
      >
        <Input
          type="number"
          inputMode="numeric"
          value={value.timeoutMinutes}
          ariaLabel="Execution timeout (minutes)"
          onChange={({ detail }) => onChange({ ...value, timeoutMinutes: detail.value })}
        />
      </FormField>
      <FormField
        label="Retention period (days)"
        description="How long Lambda keeps the history of an execution after it ends."
        constraintText="From 1 to 90 days."
        errorText={errors.retentionDays}
      >
        <Input
          type="number"
          inputMode="numeric"
          value={value.retentionDays}
          ariaLabel="Retention period (days)"
          onChange={({ detail }) => onChange({ ...value, retentionDays: detail.value })}
        />
      </FormField>
    </ColumnLayout>
  );
}
