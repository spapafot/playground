import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { FormModal } from '../../../components/FormModal';
import type { FailureMessage } from '../../../shell/notifications';
import type { HttpRouteSettings, ThrottlingLimits } from '../apigateway-types';
import { validateThrottling } from './route-settings-model';

interface EditThrottlingModalProps {
  header: string;
  settings: HttpRouteSettings;
  saving: boolean;
  error: FailureMessage | undefined;
  /** Null turns throttling off. */
  onSave: (throttling: ThrottlingLimits | null) => void;
  onDismiss: () => void;
}

/** Built without a capture. Both limits are set together, as API Gateway expects. */
export function EditThrottlingModal({
  header,
  settings,
  saving,
  error,
  onSave,
  onDismiss,
}: EditThrottlingModalProps) {
  const [isEnabled, setIsEnabled] = useState(
    settings.throttlingBurstLimit !== null || settings.throttlingRateLimit !== null,
  );
  const [burstLimit, setBurstLimit] = useState(String(settings.throttlingBurstLimit ?? ''));
  const [rateLimit, setRateLimit] = useState(String(settings.throttlingRateLimit ?? ''));
  const [showsErrors, setShowsErrors] = useState(false);
  const errors = showsErrors && isEnabled ? validateThrottling(burstLimit, rateLimit) : {};

  function save(): void {
    if (!isEnabled) {
      onSave(null);
      return;
    }
    setShowsErrors(true);
    if (Object.keys(validateThrottling(burstLimit, rateLimit)).length > 0) return;
    onSave({ burstLimit: Number(burstLimit), rateLimit: Number(rateLimit) });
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
        <FormField label="Throttling">
          <Toggle checked={isEnabled} onChange={({ detail }) => setIsEnabled(detail.checked)}>
            Enable throttling
          </Toggle>
        </FormField>
        {isEnabled && (
          <SpaceBetween size="l">
            <FormField
              label="Burst limit"
              description="The most requests API Gateway accepts at the same moment."
              errorText={errors.burstLimit}
            >
              <Input
                type="number"
                inputMode="numeric"
                value={burstLimit}
                ariaLabel="Burst limit"
                onChange={({ detail }) => setBurstLimit(detail.value)}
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
                value={rateLimit}
                ariaLabel="Rate limit"
                onChange={({ detail }) => setRateLimit(detail.value)}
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
  const [isEnabled, setIsEnabled] = useState(settings.detailedMetricsEnabled);

  return (
    <FormModal
      header={header}
      saveLabel="Save"
      saving={saving}
      error={error}
      onSave={() => onSave(isEnabled)}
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
