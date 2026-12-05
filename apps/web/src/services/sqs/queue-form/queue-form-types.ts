import type { QueueFormErrors, QueueFormValues } from './queue-form-model';

export interface QueueFormSectionProps {
  values: QueueFormValues;
  errors: QueueFormErrors['fields'];
  onChange: (changes: Partial<QueueFormValues>) => void;
}
