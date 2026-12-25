import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../components/FormModal';
import type { FailureMessage } from '../../../shell/notifications';
import type { HttpRouteSettings, ThrottlingLimits } from '../apigateway-types';
import {
  formatLimit,
  isThrottlingOn,
  throttlingChanges,
  type ThrottlingFormValues,
  toThrottlingValues,
  validateThrottling,
} from './route-settings-model';

interface EditThrottlingModalProps {
  header: string;
  /** Starts the title of the alert, such as "The throttling of route GET /orders". */
  setting: string;
  /** What the dialog was opened with, or the new state after a change elsewhere. */
  stored: HttpRouteSettings;
  /** True once throttling was turned on or off elsewhere, so the limits could not be saved. */
  hasChanged: boolean;
  saving: boolean;
  error: FailureMessage | undefined;
  /** Only the limits that the user changed. Null turns throttling off. */
  onSave: (throttling: Partial<ThrottlingLimits> | null) => void;
  onDismiss: () => void;
}

/** Built without a capture. */
export function EditThrottlingModal({
  header,
  setting,
  stored,
  hasChanged,
  saving,
  error,
  onSave,
  onDismiss,
}: EditThrottlingModalProps) {
  const [values, setValues] = useState(() => toThrottlingValues(stored));
  const [showsErrors, setShowsErrors] = useState(false);
  const errors = showsErrors ? validateThrottling(stored, values) : {};

  function change(changes: Partial<ThrottlingFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function save(): void {
    setShowsErrors(true);
    if (Object.keys(validateThrottling(stored, values)).length > 0) return;
    const throttling = throttlingChanges(stored, values);
    if (throttling === undefined) onDismiss();
    else onSave(throttling);
  }

  return (
    <FormModal
      header={header}
      saveLabel="Save"
      saving={saving}
      error={error}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {hasChanged && (
          <ChangedElsewhereAlert setting={setting}>
            {isThrottlingOn(stored)
              ? `It is on now, with a burst limit of ${formatLimit(stored.throttlingBurstLimit)} and a rate limit of ${formatLimit(stored.throttlingRateLimit)}. Saving again replaces them.`
              : 'It is off now. Saving again turns it on with both limits.'}
          </ChangedElsewhereAlert>
        )}
        <FormField label="Throttling">
          <Toggle
            checked={values.isEnabled}
            onChange={({ detail }) => change({ isEnabled: detail.checked })}
          >
            Enable throttling
          </Toggle>
        </FormField>
        {values.isEnabled && (
          <SpaceBetween size="l">
            <FormField
              label="Burst limit"
              description="The most requests API Gateway accepts at the same moment."
              errorText={errors.burstLimit}
            >
              <Input
                type="number"
                inputMode="numeric"
                value={values.burstLimit}
                ariaLabel="Burst limit"
                onChange={({ detail }) => change({ burstLimit: detail.value })}
              />
            </FormField>
            <FormField
              label="Rate limit"
              description="The steady number of requests per second API Gateway accepts."
              errorText={errors.rateLimit}
            >
              <Input
                type="number"
                inputMode="decimal"
                value={values.rateLimit}
                ariaLabel="Rate limit"
                onChange={({ detail }) => change({ rateLimit: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </FormModal>
  );
}

interface EditMetricsModalProps {
  header: string;
  settings: HttpRouteSettings;
  saving: boolean;
  error: FailureMessage | undefined;
  onSave: (detailedMetricsEnabled: boolean) => void;
  onDismiss: () => void;
}

/** Built without a capture. */
export function EditMetricsModal({
  header,
  settings,
  saving,
  error,
  onSave,
  onDismiss,
}: EditMetricsModalProps) {
  const [opened] = useState(settings.detailedMetricsEnabled);
  const [isEnabled, setIsEnabled] = useState(opened);

  return (
    <FormModal
      header={header}
      saveLabel="Save"
      saving={saving}
      error={error}
      onSave={() => (isEnabled === opened ? onDismiss() : onSave(isEnabled))}
      onDismiss={onDismiss}
    >
      <FormField
        label="Detailed route metrics"
        description="Sends metrics for each route to CloudWatch. May incur CloudWatch fees."
      >
        <Toggle checked={isEnabled} onChange={({ detail }) => setIsEnabled(detail.checked)}>
          Enable detailed route metrics
        </Toggle>
      </FormField>
    </FormModal>
  );
}
