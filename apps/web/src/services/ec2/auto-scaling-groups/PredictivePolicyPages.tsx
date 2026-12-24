import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { NotEditablePage } from '../components/NotEditablePage';
import { ec2Paths } from '../ec2-paths';
import { hasErrors, usedByApplicationLoadBalancer } from './asg-forms';
import { PREDICTIVE_METRIC_LABELS } from './asg-format';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import { useScalingPolicies, useTargetGroupOptions } from './auto-scaling-groups-queries';
import type {
  AutoScalingGroupSummary,
  PredictiveMetricType,
  TargetGroupOption,
} from './auto-scaling-groups-types';
import {
  ALB_REQUEST_COUNT_PAIR,
  DEFAULT_PRE_LAUNCH_SECONDS,
  EMPTY_PREDICTIVE_POLICY,
  MAX_BUFFER_PERCENT,
  MAX_PRE_LAUNCH_SECONDS,
  type PredictivePolicyDraft,
  type PredictivePolicyErrors,
  toPredictivePolicyChanges,
  toPredictivePolicyDraft,
  toPredictivePolicyInput,
  validatePredictivePolicy,
} from './predictive-policy-form';
import { GroupLoader } from './ScalingPolicyPages';
import { NO_TARGET_GROUP_REASON, SecondsInput } from './TargetTrackingFields';
import { useGroupChange } from './use-group-change';

interface SectionProps {
  draft: PredictivePolicyDraft;
  errors: PredictivePolicyErrors;
  onChange: (changes: Partial<PredictivePolicyDraft>) => void;
}

function MetricFields({
  draft,
  errors,
  onChange,
  targetGroups,
}: SectionProps & { targetGroups: readonly TargetGroupOption[] }) {
  const metricOptions: SelectProps.Option[] = Object.entries(PREDICTIVE_METRIC_LABELS).map(
    ([value, label]) => {
      const isUnavailable = value === ALB_REQUEST_COUNT_PAIR && targetGroups.length === 0;
      return {
        value,
        label,
        disabled: isUnavailable,
        disabledReason: isUnavailable ? NO_TARGET_GROUP_REASON : undefined,
      };
    },
  );
  const targetGroupOptions: SelectProps.Option[] = targetGroups.map((targetGroup) => ({
    value: targetGroup.targetGroupArn,
    label: targetGroup.targetGroupName ?? targetGroup.targetGroupArn,
  }));
  return (
    <SpaceBetween size="l">
      <FormField
        label="Metrics"
        description="The forecast comes from the total of this metric over all instances of the group."
      >
        <Select
          options={metricOptions}
          selectedOption={metricOptions.find(({ value }) => value === draft.metricType) ?? null}
          onChange={({ detail }) =>
            onChange({ metricType: detail.selectedOption.value as PredictiveMetricType })
          }
        />
      </FormField>
      {draft.metricType === ALB_REQUEST_COUNT_PAIR && (
        <FormField label="Target group" errorText={errors.targetGroupArn}>
          <Select
            placeholder="Select a target group"
            options={targetGroupOptions}
            selectedOption={
              targetGroupOptions.find(({ value }) => value === draft.targetGroupArn) ?? null
            }
            onChange={({ detail }) =>
              onChange({ targetGroupArn: detail.selectedOption.value ?? null })
            }
          />
        </FormField>
      )}
      <FormField
        label="Target utilization"
        description="The value that each instance should have. The forecast load divided by it gives the capacity."
        errorText={errors.targetValue}
      >
        <Input
          type="number"
          inputMode="decimal"
          value={draft.targetValue}
          onChange={({ detail }) => onChange({ targetValue: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function CapacityFields({ draft, errors, onChange }: SectionProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Pre-launch instances"
        description="How long before the hour of the forecast the instances launch, so that they are ready in time."
        constraintText={`0-${MAX_PRE_LAUNCH_SECONDS} seconds. Leave it empty for ${DEFAULT_PRE_LAUNCH_SECONDS} seconds.`}
        errorText={errors.preLaunchSeconds}
      >
        <SecondsInput
          value={draft.preLaunchSeconds}
          invalid={Boolean(errors.preLaunchSeconds)}
          onChange={(preLaunchSeconds) => onChange({ preLaunchSeconds })}
        />
      </FormField>
      <Checkbox
        checked={draft.mayExceedMaximum}
        onChange={({ detail }) => onChange({ mayExceedMaximum: detail.checked })}
        description="Without this, the forecast stops at the maximum capacity of the group."
      >
        Increase the maximum capacity when the forecast is close to it or above it
      </Checkbox>
      {draft.mayExceedMaximum && (
        <FormField
          label="Buffer above the forecast capacity"
          constraintText={`0-${MAX_BUFFER_PERCENT} percent`}
          errorText={errors.bufferPercent}
        >
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <Input
              type="number"
              inputMode="numeric"
              value={draft.bufferPercent}
              onChange={({ detail }) => onChange({ bufferPercent: detail.value })}
            />
            <Box variant="span">percent</Box>
          </SpaceBetween>
        </FormField>
      )}
    </SpaceBetween>
  );
}

interface PredictivePolicyFormProps {
  group: AutoScalingGroupSummary;
  isEdit: boolean;
  initialDraft: PredictivePolicyDraft;
  /** Names that a new policy cannot take. */
  takenNames: readonly string[];
  targetGroups: readonly TargetGroupOption[];
}

function PredictivePolicyForm({
  group,
  isEdit,
  initialDraft,
  takenNames,
  targetGroups,
}: PredictivePolicyFormProps) {
  const navigate = useNavigate();
  // Kept as loaded: an edit sends only what the user changed since then
  const [loaded] = useState(initialDraft);
  const [draft, setDraft] = useState(loaded);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const policyName = draft.policyName.trim();
  const groupPath = ec2Paths.autoScalingGroup(group.name);
  const { save, isSaving } = useGroupChange({
    change: (next: PredictivePolicyDraft) =>
      isEdit
        ? autoScalingGroupsApi.updatePolicy(
            group.name,
            loaded.policyName,
            toPredictivePolicyChanges(next, loaded),
          )
        : autoScalingGroupsApi.createPolicy(group.name, toPredictivePolicyInput(next)),
    success: `Successfully ${isEdit ? 'updated' : 'created'} scaling policy ${policyName}.`,
    failure: `Failed to ${isEdit ? 'update' : 'create'} scaling policy ${policyName}`,
    onDone: () => navigate(groupPath),
  });
  const title = isEdit ? 'Edit predictive scaling policy' : 'Create predictive scaling policy';
  const errors = validatePredictivePolicy(draft, takenNames);
  const section: SectionProps = {
    draft,
    errors: isSubmitted ? errors : {},
    onChange: (changes) => setDraft((current) => ({ ...current, ...changes })),
  };

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (!hasErrors(errors)) save(draft);
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic={title} />}
            description="Predictive scaling learns the daily pattern of the load and forecasts the capacity for each hour."
          >
            {title}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={isEdit ? 'Update' : 'Create'}
            isSubmitting={isSaving}
            onCancel={() => navigate(groupPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Policy details</Header>}>
            <SpaceBetween size="l">
              <FormField label="Policy name" errorText={section.errors.policyName}>
                <Input
                  // The name identifies the policy, so an edit keeps it
                  disabled={isEdit}
                  value={draft.policyName}
                  onChange={({ detail }) => section.onChange({ policyName: detail.value })}
                />
              </FormField>
              <Toggle
                checked={draft.scalesFromForecast}
                onChange={({ detail }) => section.onChange({ scalesFromForecast: detail.checked })}
                description="With this off, the policy only makes forecasts. The emulator saves this setting, but it never scales the group from a forecast."
              >
                Scale based on forecast
              </Toggle>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Metrics and target utilization</Header>}>
            <MetricFields
              {...section}
              targetGroups={targetGroups.filter(
                (targetGroup) =>
                  group.targetGroupArns.includes(targetGroup.targetGroupArn) &&
                  usedByApplicationLoadBalancer(targetGroup),
              )}
            />
          </Container>
          <Container header={<Header variant="h2">Capacity</Header>}>
            <CapacityFields {...section} />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

function PolicyFormLoader({
  group,
  editedName,
}: {
  group: AutoScalingGroupSummary;
  /** The policy that is edited; left out on the create page. */
  editedName?: string;
}) {
  const policies = useScalingPolicies(group.name);
  const targetGroups = useTargetGroupOptions();
  const failed = [policies, targetGroups].find((query) => query.error);
  if (failed?.error) {
    return (
      <ResourceErrorAlert
        error={failed.error}
        resourceLabel="scaling policy"
        onRetry={() => void failed.refetch()}
      />
    );
  }
  // The form starts from the policy and its target group, so it waits for both
  if (!policies.data || !targetGroups.data) return <LoadingState text="Loading scaling policy" />;
  if (editedName === undefined) {
    return (
      <PredictivePolicyForm
        group={group}
        isEdit={false}
        initialDraft={EMPTY_PREDICTIVE_POLICY}
        takenNames={policies.data.map((policy) => policy.policyName)}
        targetGroups={targetGroups.data}
      />
    );
  }
  const policy = policies.data.find((candidate) => candidate.policyName === editedName);
  const back = {
    backHref: ec2Paths.autoScalingGroup(group.name),
    backText: `Go to ${group.name}`,
  };
  if (!policy?.predictive) {
    return (
      <NotFoundState
        title="Predictive scaling policy not found"
        message={`The Auto Scaling group ${group.name} has no predictive scaling policy ${editedName}.`}
        {...back}
      />
    );
  }
  if (!policy.predictive.metricType) {
    return (
      <NotEditablePage
        title="Edit predictive scaling policy"
        header="This policy can't be edited here"
        reason="The policy uses custom metrics. The form offers predefined metrics only, so a change here would replace them."
        {...back}
      />
    );
  }
  return (
    <PredictivePolicyForm
      group={group}
      isEdit
      initialDraft={toPredictivePolicyDraft(policy, targetGroups.data)}
      takenNames={[]}
      targetGroups={targetGroups.data}
    />
  );
}

export function CreatePredictivePolicyPage() {
  const { autoScalingGroupName = '' } = useParams();
  return (
    <GroupLoader name={autoScalingGroupName}>
      {(group) => <PolicyFormLoader group={group} />}
    </GroupLoader>
  );
}

export function EditPredictivePolicyPage() {
  const { autoScalingGroupName = '', policyName = '' } = useParams();
  return (
    <GroupLoader name={autoScalingGroupName}>
      {(group) => <PolicyFormLoader group={group} editedName={policyName} />}
    </GroupLoader>
  );
}
