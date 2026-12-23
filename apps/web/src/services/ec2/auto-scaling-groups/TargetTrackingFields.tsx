import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import {
  ALB_REQUEST_COUNT_METRIC,
  type TargetTrackingDraft,
  type TargetTrackingErrors,
} from './asg-forms';
import { METRIC_TYPE_LABELS } from './asg-format';
import type { TargetGroupOption, TargetTrackingMetricType } from './auto-scaling-groups-types';

export const NO_TARGET_GROUP_REASON =
  'Attach a target group that an Application Load Balancer uses to choose this metric.';

export const DEFAULT_WARMUP_TEXT =
  'Leave it empty for the default instance warmup of the group, or its default cooldown.';

interface SecondsInputProps {
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}

/** A whole number of seconds with the unit beside it. */
export function SecondsInput({ value, invalid, onChange }: SecondsInputProps) {
  return (
    <SpaceBetween direction="horizontal" size="xs" alignItems="center">
      <Input
        type="number"
        inputMode="numeric"
        value={value}
        invalid={invalid}
        onChange={({ detail }) => onChange(detail.value)}
      />
      <Box variant="span">seconds</Box>
    </SpaceBetween>
  );
}

interface TargetTrackingFieldsProps {
  draft: TargetTrackingDraft;
  errors: TargetTrackingErrors;
  /** Target groups an Application Load Balancer uses, for the request count metric. */
  targetGroups: readonly TargetGroupOption[];
  /** The name identifies the policy, so an edit keeps it. */
  isNameFixed?: boolean;
  onChange: (changes: Partial<TargetTrackingDraft>) => void;
}

/** The target tracking settings of wizard step 4 and of Create dynamic scaling policy. */
export function TargetTrackingFields({
  draft,
  errors,
  targetGroups,
  isNameFixed = false,
  onChange,
}: TargetTrackingFieldsProps) {
  const metricOptions: SelectProps.Option[] = (
    Object.entries(METRIC_TYPE_LABELS) as Array<[TargetTrackingMetricType, string]>
  ).map(([value, label]) => {
    const unavailable = value === ALB_REQUEST_COUNT_METRIC && targetGroups.length === 0;
    return {
      value,
      label,
      disabled: unavailable,
      disabledReason: unavailable ? NO_TARGET_GROUP_REASON : undefined,
    };
  });
  const targetGroupOptions: SelectProps.Option[] = targetGroups.map((targetGroup) => ({
    value: targetGroup.targetGroupArn,
    label: targetGroup.targetGroupName ?? targetGroup.targetGroupArn,
  }));

  return (
    <SpaceBetween size="l">
      <FormField label="Scaling policy name" errorText={errors.policyName}>
        <Input
          value={draft.policyName}
          invalid={Boolean(errors.policyName)}
          disabled={isNameFixed}
          onChange={({ detail }) => onChange({ policyName: detail.value })}
        />
      </FormField>
      <FormField
        label="Metric type"
        info={<InfoLink topic="Metric type" />}
        description="Monitored metric that determines if resource utilization is too low or high. If using EC2 metrics, consider enabling detailed monitoring for better scaling performance."
      >
        <Select
          options={metricOptions}
          selectedOption={metricOptions.find((option) => option.value === draft.metricType) ?? null}
          onChange={({ detail }) =>
            onChange({ metricType: detail.selectedOption.value as TargetTrackingMetricType })
          }
        />
      </FormField>
      {draft.metricType === ALB_REQUEST_COUNT_METRIC && (
        <FormField label="Target group" errorText={errors.targetGroupArn}>
          <Select
            placeholder="Select a target group"
            options={targetGroupOptions}
            invalid={Boolean(errors.targetGroupArn)}
            selectedOption={
              targetGroupOptions.find((option) => option.value === draft.targetGroupArn) ?? null
            }
            onChange={({ detail }) =>
              onChange({ targetGroupArn: detail.selectedOption.value ?? null })
            }
          />
        </FormField>
      )}
      <FormField label="Target value" errorText={errors.targetValue}>
        <Input
          type="number"
          inputMode="decimal"
          value={draft.targetValue}
          invalid={Boolean(errors.targetValue)}
          onChange={({ detail }) => onChange({ targetValue: detail.value })}
        />
      </FormField>
      <FormField
        label="Instance warmup"
        info={<InfoLink topic="Instance warmup" />}
        constraintText={DEFAULT_WARMUP_TEXT}
        errorText={errors.instanceWarmup}
      >
        <SecondsInput
          value={draft.instanceWarmup}
          invalid={Boolean(errors.instanceWarmup)}
          onChange={(instanceWarmup) => onChange({ instanceWarmup })}
        />
      </FormField>
      <Checkbox
        checked={draft.disableScaleIn}
        onChange={({ detail }) => onChange({ disableScaleIn: detail.checked })}
      >
        Disable scale in to create only a scale-out policy
      </Checkbox>
    </SpaceBetween>
  );
}
