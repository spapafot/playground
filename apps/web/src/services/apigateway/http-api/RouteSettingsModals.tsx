import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { type ReactNode, useState } from 'react';

import type { HttpRouteSettings, ThrottlingLimits } from '../apigateway-types';
import { validateThrottling } from './route-settings-model';

interface SettingsModalProps {
  header: string;
  saving: boolean;
  onSave: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

function SettingsModal({ header, saving, onSave, onDismiss, children }: SettingsModalProps) {
  return (
    <Modal
      visible
      header={header}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} onClick={onSave}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {children}
    </Modal>
  );
}

interface EditThrottlingModalProps {
  header: string;
  settings: HttpRouteSettings;
  saving: boolean;
  /** Null turns throttling off. */
  onSave: (throttling: ThrottlingLimits | null) => void;
  onDismiss: () => void;
}

/** Built without a capture. Both limits are set together, as API Gateway expects. */
export function EditThrottlingModal({
  header,
  settings,
  saving,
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
    <SettingsModal header={header} saving={saving} onSave={save} onDismiss={onDismiss}>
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
    </SettingsModal>
  );
}

interface EditMetricsModalProps {
  header: string;
  settings: HttpRouteSettings;
  saving: boolean;
  onSave: (detailedMetricsEnabled: boolean) => void;
  onDismiss: () => void;
}

/** Built without a capture. */
export function EditMetricsModal({
  header,
  settings,
  saving,
  onSave,
  onDismiss,
}: EditMetricsModalProps) {
  const [isEnabled, setIsEnabled] = useState(settings.detailedMetricsEnabled);

  return (
    <SettingsModal
      header={header}
      saving={saving}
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
    </SettingsModal>
  );
}
