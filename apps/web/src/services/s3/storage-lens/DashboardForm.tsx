import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent, type ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { DEFAULT_REGION } from '../../../config';
import { formatRegion } from '../../../utils/format';
import {
  AggregationSection,
  ScopeSection,
  TierSection,
  type SettingsSectionProps,
} from './DashboardSettingsFields';
import { MetricsExportSection } from './MetricsExportSection';
import {
  toDashboardSettings,
  validateDashboardForm,
  type DashboardFormValues,
} from './storage-lens-form';
import type { DashboardSettings } from './storage-lens-types';

interface DashboardFormProps {
  initialValues: DashboardFormValues;
  /** The name: an input on the create page, text on the edit page. */
  renderNameField: (isSubmitted: boolean) => ReactNode;
  /** Sections after the settings, such as the tags of a new dashboard. */
  renderFooter?: (isSubmitted: boolean) => ReactNode;
  submitLabel: string;
  error: ApiError | null;
  isSubmitting: boolean;
  /** Called with valid settings only. */
  onSubmit: (settings: DashboardSettings) => void;
  onCancel: () => void;
}

/** The settings of a Storage Lens dashboard, shared by "Create dashboard" and "Edit dashboard". */
export function DashboardForm({
  initialValues,
  renderNameField,
  renderFooter,
  submitLabel,
  error,
  isSubmitting,
  onSubmit,
  onCancel,
}: DashboardFormProps) {
  const [form, setForm] = useState(initialValues);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateDashboardForm(form);
  const sectionProps: SettingsSectionProps = {
    form,
    errors: isSubmitted ? errors : {},
    onChange: (update) => setForm((current) => ({ ...current, ...update })),
  };

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    onSubmit(toDashboardSettings(form));
  }

  return (
    <form onSubmit={submit}>
      <Form
        errorText={error?.message}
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
                    sectionProps.onChange({ isEnabled: detail.value === 'enabled' })
                  }
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <ScopeSection {...sectionProps} />
          <TierSection {...sectionProps} />
          {form.tier === 'advanced' && <AggregationSection {...sectionProps} />}
          <MetricsExportSection {...sectionProps} />
          {renderFooter?.(isSubmitted)}
        </SpaceBetween>
      </Form>
    </form>
  );
}
