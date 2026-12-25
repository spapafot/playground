import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { useNotifications } from '../../../../shell/notifications';
import { isSameValue } from '../../../../utils/changed-fields';
import {
  useCreateAnomalyDetector,
  useUpdateAnomalyDetector,
} from '../log-group/settings/log-settings-queries';
import type {
  AnomalyDetector,
  EvaluationFrequency,
} from '../log-group/settings/log-settings-types';
import { FREQUENCY_OPTIONS } from './anomaly-format';

const MIN_VISIBILITY_DAYS = 7;
const MAX_VISIBILITY_DAYS = 90;
const DEFAULT_FREQUENCY: EvaluationFrequency = 'FIVE_MIN';
const DETECTOR_EXISTS_CODE = 'ResourceAlreadyExistsException';

interface AnomalyDetectorModalProps {
  logGroupName: string;
  /** Set to edit this detector; otherwise a new one is created for the group. */
  detector?: AnomalyDetector;
  onDismiss: () => void;
}

/** What the fields show: the settings of a detector, or the defaults of a new one. */
function detectorSettings(detector?: AnomalyDetector) {
  return {
    enabled: detector?.status !== 'PAUSED',
    evaluationFrequency:
      (detector?.evaluationFrequency as EvaluationFrequency | null | undefined) ??
      DEFAULT_FREQUENCY,
    filterPattern: detector?.filterPattern ?? '',
    anomalyVisibilityTime: detector?.anomalyVisibilityTime ?? MIN_VISIBILITY_DAYS,
  };
}

function visibilityError(text: string): string | undefined {
  const days = Number(text);
  if (!Number.isInteger(days) || days < MIN_VISIBILITY_DAYS || days > MAX_VISIBILITY_DAYS) {
    return `Enter a whole number of days from ${MIN_VISIBILITY_DAYS} to ${MAX_VISIBILITY_DAYS}.`;
  }
  return undefined;
}

/** Built without a capture: create a detector for one log group, or edit one. */
export function AnomalyDetectorModal({
  logGroupName,
  detector,
  onDismiss,
}: AnomalyDetectorModalProps) {
  const { notify } = useNotifications();
  const create = useCreateAnomalyDetector();
  const update = useUpdateAnomalyDetector();
  const [opened] = useState(() => detectorSettings(detector));
  const [name, setName] = useState('');
  const [frequency, setFrequency] = useState(opened.evaluationFrequency);
  const [filterPattern, setFilterPattern] = useState(opened.filterPattern);
  const [visibility, setVisibility] = useState(String(opened.anomalyVisibilityTime));
  const [isActive, setIsActive] = useState(opened.enabled);
  const [errors, setErrors] = useState<{ name?: string; visibility?: string }>({});
  const [formError, setFormError] = useState<string | undefined>();
  const isPending = create.isPending || update.isPending;

  function done(message: string): void {
    notify({ type: 'success', content: message });
    onDismiss();
  }

  function submit(): void {
    const found = {
      name: !detector && !name.trim() ? 'Enter a detector name.' : undefined,
      visibility: visibilityError(visibility),
    };
    setErrors(found);
    if (found.name || found.visibility) return;
    setFormError(undefined);
    const shared = {
      evaluationFrequency: frequency,
      filterPattern,
      anomalyVisibilityTime: Number(visibility),
    };
    if (detector) {
      const settings = { ...shared, enabled: isActive };
      if (isSameValue(settings, opened)) {
        onDismiss();
        return;
      }
      update.mutate(
        { arn: detector.arn, input: { ...settings, loaded: opened } },
        {
          onSuccess: () => done(`Anomaly detector ${detector.name} was updated.`),
          onError: (error) => setFormError(error.message),
        },
      );
      return;
    }
    create.mutate(
      { ...shared, name: name.trim(), logGroupName },
      {
        onSuccess: (created) => done(`Anomaly detector ${created.name} was created.`),
        onError: (error) => {
          if (error.code === DETECTOR_EXISTS_CODE) {
            setErrors({ name: 'An anomaly detector with this name already exists.' });
            return;
          }
          setFormError(error.message);
        },
      },
    );
  }

  return (
    <Modal
      visible
      header={detector ? `Edit anomaly detector ${detector.name}` : 'Create anomaly detector'}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={isPending} onClick={submit}>
              {detector ? 'Save' : 'Create anomaly detector'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Form errorText={formError}>
        <SpaceBetween size="l">
          {!detector && (
            <FormField label="Detector name" errorText={errors.name}>
              <Input value={name} onChange={({ detail }) => setName(detail.value)} />
            </FormField>
          )}
          {detector && (
            <Toggle checked={isActive} onChange={({ detail }) => setIsActive(detail.checked)}>
              Active
            </Toggle>
          )}
          <FormField
            label="Evaluation frequency"
            description="How often the detector looks for anomalies in the log group."
          >
            <Select
              selectedOption={
                FREQUENCY_OPTIONS.find((option) => option.value === frequency) ?? null
              }
              options={FREQUENCY_OPTIONS}
              onChange={({ detail }) =>
                setFrequency(
                  (detail.selectedOption.value as EvaluationFrequency) ?? DEFAULT_FREQUENCY,
                )
              }
            />
          </FormField>
          <FormField
            label="Filter pattern - optional"
            description="Only the log events that match the pattern are analyzed."
          >
            <Input
              value={filterPattern}
              onChange={({ detail }) => setFilterPattern(detail.value)}
            />
          </FormField>
          <FormField
            label="Anomaly visibility time"
            description="The number of days an anomaly stays visible after it was last seen."
            constraintText={`${MIN_VISIBILITY_DAYS} to ${MAX_VISIBILITY_DAYS} days.`}
            errorText={errors.visibility}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={visibility}
              onChange={({ detail }) => setVisibility(detail.value)}
            />
          </FormField>
        </SpaceBetween>
      </Form>
    </Modal>
  );
}
