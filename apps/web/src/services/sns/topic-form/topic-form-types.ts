import type { TopicFormErrors, TopicFormMode, TopicFormValues } from './topic-form-model';

export interface TopicFormSectionProps {
  mode: TopicFormMode;
  values: TopicFormValues;
  errors: TopicFormErrors;
  onChange: (changes: Partial<TopicFormValues>) => void;
}
