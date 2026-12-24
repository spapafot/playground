import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent, type ReactNode } from 'react';

import { isChangedSinceOpened, type ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { DEFAULT_REGION } from '../../../config';
import { formatRegion } from '../../../utils/format';

/** What each section of a dashboard form gets. */
export interface FormSectionProps<Values, Errors> {
  form: Values;
  /** Empty until the form was submitted. */
  errors: Partial<Errors>;
  onChange: (update: Partial<Values>) => void;
}

interface StatusValues {
  isEnabled: boolean;
}

interface DashboardFormProps<Values extends StatusValues, Errors extends object, Settings> {
  initialValues: Values;
  validate: (form: Values) => Errors;
  /** Called with valid values only. */
  toSettings: (form: Values) => Settings;
  /** The name: an input on the create page, text on the edit page. */
  renderNameField: (isSubmitted: boolean) => ReactNode;
  /** The sections after "General". */
  renderSections: (props: FormSectionProps<Values, Errors>) => ReactNode;
  /** Sections after the settings, such as the tags of a new dashboard. */
  renderFooter?: (isSubmitted: boolean) => ReactNode;
  /** Stands above the buttons, such as a warning about a change made elsewhere. */
  notice?: ReactNode;
  submitLabel: string;
  error: ApiError | null;
  isSubmitting: boolean;
  onSubmit: (settings: Settings) => void;
  onCancel: () => void;
}

/**
 * The settings of an S3 Storage Lens dashboard, for general purpose buckets or table buckets,
 * shared by "Create dashboard" and "Edit dashboard".
 */
export function DashboardForm<Values extends StatusValues, Errors extends object, Settings>({
  initialValues,
  validate,
  toSettings,
  renderNameField,
  renderSections,
  renderFooter,
  notice,
  submitLabel,
  error,
  isSubmitting,
  onSubmit,
  onCancel,
}: DashboardFormProps<Values, Errors, Settings>) {
  const [form, setForm] = useState(initialValues);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validate(form);
  const onChange = (update: Partial<Values>) => setForm((current) => ({ ...current, ...update }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    onSubmit(toSettings(form));
  }

  return (
    <form onSubmit={submit}>
      <Form
        errorText={isChangedSinceOpened(error) ? undefined : error?.message}
        actions={
          <FormActions submitLabel={submitLabel} isSubmitting={isSubmitting} onCancel={onCancel} />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">General</Header>}>
            <SpaceBetween size="l">
              <FormField label="Home Region">{formatRegion(DEFAULT_REGION)}</FormField>
              {renderNameField(isSubmitted)}
              <FormField label="Status">
                <RadioGroup
                  value={form.isEnabled ? 'enabled' : 'disabled'}
                  items={[
                    { value: 'enabled', label: 'Enabled' },
                    { value: 'disabled', label: 'Disabled' },
                  ]}
                  onChange={({ detail }) =>
                    // Values only widens StatusValues, so this is a valid partial of it
                    onChange({ isEnabled: detail.value === 'enabled' } as Partial<Values>)
                  }
                />
              </FormField>
            </SpaceBetween>
          </Container>
          {renderSections({ form, errors: isSubmitted ? errors : {}, onChange })}
          {renderFooter?.(isSubmitted)}
          {notice}
        </SpaceBetween>
      </Form>
    </form>
  );
}

interface DashboardNameFieldProps {
  value: string;
  errorText: string | undefined;
  onChange: (name: string) => void;
}

/** The name input of "Create dashboard". */
export function DashboardNameField({ value, errorText, onChange }: DashboardNameFieldProps) {
  return (
    <FormField
      label="Dashboard name"
      constraintText="Up to 64 letters, digits, hyphens, periods and underscores. You can't change the name after the dashboard is created."
      errorText={errorText}
    >
      <Input value={value} onChange={({ detail }) => onChange(detail.value)} />
    </FormField>
  );
}
