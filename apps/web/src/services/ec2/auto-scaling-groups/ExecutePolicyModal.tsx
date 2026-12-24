import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormModal } from '../../../components/FormModal';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import type {
  ExecutePolicyInput,
  ScalingAlarmOption,
  ScalingPolicySummary,
} from './auto-scaling-groups-types';
import { useGroupDialogChange } from './use-group-change';

const NUMBER_ERROR = 'Enter a number.';

function parseNumber(text: string): number | null {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isFinite(value) ? value : null;
}

interface ExecutePolicyModalProps {
  groupName: string;
  policy: ScalingPolicySummary;
  alarm: ScalingAlarmOption | undefined;
  onDismiss: () => void;
}

/** Runs a policy by hand. A step scaling policy picks its step from the two values. */
export function ExecutePolicyModal({
  groupName,
  policy,
  alarm,
  onDismiss,
}: ExecutePolicyModalProps) {
  const isStep = policy.policyType === 'StepScaling';
  const [metricValue, setMetricValue] = useState('');
  const [breachThreshold, setBreachThreshold] = useState(String(alarm?.threshold ?? ''));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const {
    save,
    isSaving,
    error: saveError,
  } = useGroupDialogChange({
    change: (input: ExecutePolicyInput) =>
      autoScalingGroupsApi.executePolicy(groupName, policy.policyName, input),
    success: `Successfully executed scaling policy ${policy.policyName}.`,
    failure: `Failed to execute scaling policy ${policy.policyName}`,
    onDone: onDismiss,
  });
  const metric = parseNumber(metricValue);
  const threshold = parseNumber(breachThreshold);

  function submit(): void {
    setIsSubmitted(true);
    if (!isStep) save({});
    else if (metric !== null && threshold !== null) {
      save({ metricValue: metric, breachThreshold: threshold });
    }
  }

  return (
    <FormModal
      header="Execute policy"
      saveLabel="Execute"
      saving={isSaving}
      error={saveError}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <Box>
          The group changes its capacity as {policy.policyName} says, whatever the state of its
          alarm is.
        </Box>
        {isStep && (
          <FormField
            label="Metric value"
            description="The value of the metric to assume. It picks the step."
            errorText={isSubmitted && metric === null ? NUMBER_ERROR : undefined}
          >
            <Input
              inputMode="decimal"
              value={metricValue}
              onChange={({ detail }) => setMetricValue(detail.value)}
            />
          </FormField>
        )}
        {isStep && (
          <FormField
            label="Breach threshold"
            description="The threshold that the steps start from."
            errorText={isSubmitted && threshold === null ? NUMBER_ERROR : undefined}
          >
            <Input
              inputMode="decimal"
              value={breachThreshold}
              onChange={({ detail }) => setBreachThreshold(detail.value)}
            />
          </FormField>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
