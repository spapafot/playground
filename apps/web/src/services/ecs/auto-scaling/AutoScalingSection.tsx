import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useId } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { formatScalingMetric } from './auto-scaling-format';
import {
  MAX_POLICIES,
  newPolicyDraft,
  type AutoScalingErrors,
  type AutoScalingValues,
  type ScalingMetric,
  type ScalingPolicyDraft,
  type ScalingPolicyErrors,
} from './auto-scaling-model';

const METRIC_OPTIONS = (
  ['ECSServiceAverageCPUUtilization', 'ECSServiceAverageMemoryUtilization'] as ScalingMetric[]
).map((metric) => ({
  value: metric,
  label: formatScalingMetric(metric),
  description: metric,
}));

function NumberField({
  label,
  description,
  constraintText,
  value,
  error,
  onChange,
}: {
  label: string;
  description?: string;
  constraintText?: string;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <FormField
      label={label}
      description={description}
      constraintText={constraintText}
      errorText={error}
    >
      <Input
        ariaLabel={label}
        type="number"
        inputMode="decimal"
        value={value}
        invalid={Boolean(error)}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

function PolicyFields({
  policy,
  position,
  errors,
  onChange,
  onRemove,
}: {
  policy: ScalingPolicyDraft;
  position: number;
  errors: ScalingPolicyErrors | undefined;
  onChange: (changes: Partial<ScalingPolicyDraft>) => void;
  onRemove: () => void;
}) {
  const metricControlId = useId();
  return (
    <SpaceBetween size="m">
      <Header
        variant="h3"
        actions={
          <Button
            formAction="none"
            ariaLabel={`Remove scaling policy ${position}`}
            onClick={onRemove}
          >
            Remove
          </Button>
        }
      >
        Scaling policy {position}
      </Header>
      <ColumnLayout columns={2}>
        <FormField label="Policy name" errorText={errors?.policyName}>
          <Input
            ariaLabel="Policy name"
            value={policy.policyName}
            invalid={Boolean(errors?.policyName)}
            onChange={({ detail }) => onChange({ policyName: detail.value })}
          />
        </FormField>
        <FormField
          label="ECS service metric"
          controlId={metricControlId}
          errorText={errors?.metric}
        >
          <Select
            controlId={metricControlId}
            options={METRIC_OPTIONS}
            selectedOption={METRIC_OPTIONS.find(({ value }) => value === policy.metric) ?? null}
            invalid={Boolean(errors?.metric)}
            onChange={({ detail }) =>
              onChange({ metric: detail.selectedOption.value as ScalingMetric })
            }
          />
        </FormField>
        <NumberField
          label="Target value"
          constraintText="A percentage above 0, up to 100. Decimals are allowed."
          value={policy.targetValue}
          error={errors?.targetValue}
          onChange={(targetValue) => onChange({ targetValue })}
        />
        <NumberField
          label="Scale-out cooldown period"
          constraintText="Seconds between two increases."
          value={policy.scaleOutCooldown}
          error={errors?.scaleOutCooldown}
          onChange={(scaleOutCooldown) => onChange({ scaleOutCooldown })}
        />
        <NumberField
          label="Scale-in cooldown period"
          constraintText="Seconds between two decreases."
          value={policy.scaleInCooldown}
          error={errors?.scaleInCooldown}
          onChange={(scaleInCooldown) => onChange({ scaleInCooldown })}
        />
        <Checkbox
          checked={policy.disableScaleIn}
          description="The policy adds tasks, and never removes them."
          onChange={({ detail }) => onChange({ disableScaleIn: detail.checked })}
        >
          Turn off scale-in
        </Checkbox>
      </ColumnLayout>
    </SpaceBetween>
  );
}

interface AutoScalingSectionProps {
  values: AutoScalingValues;
  errors: AutoScalingErrors;
  onChange: (changes: Partial<AutoScalingValues>) => void;
  /** Policies of the service that the form can't edit, such as step scaling. */
  otherPolicyNames?: readonly string[];
}

/** "Service auto scaling" of Create service and Update service, built without a capture. */
export function AutoScalingSection({
  values,
  errors,
  onChange,
  otherPolicyNames = [],
}: AutoScalingSectionProps) {
  function changePolicy(id: string, changes: Partial<ScalingPolicyDraft>): void {
    onChange({
      policies: values.policies.map((policy) =>
        policy.id === id ? { ...policy, ...changes } : policy,
      ),
    });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Service auto scaling" />}
          description="Adjust the desired tasks within limits, in response to CloudWatch alarms."
        >
          Service auto scaling - <i>optional</i>
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Toggle
          checked={values.enabled}
          onChange={({ detail }) => onChange({ enabled: detail.checked })}
        >
          Use service auto scaling
        </Toggle>
        {values.enabled && (
          <NumberField
            label="Minimum number of tasks"
            description="The lower limit of the desired tasks."
            value={values.minCapacity}
            error={errors.minCapacity}
            onChange={(minCapacity) => onChange({ minCapacity })}
          />
        )}
        {values.enabled && (
          <NumberField
            label="Maximum number of tasks"
            description="The upper limit of the desired tasks."
            value={values.maxCapacity}
            error={errors.maxCapacity}
            onChange={(maxCapacity) => onChange({ maxCapacity })}
          />
        )}
        {values.enabled &&
          values.policies.map((policy, index) => (
            <PolicyFields
              key={policy.id}
              policy={policy}
              position={index + 1}
              errors={errors.policies[index]}
              onChange={(changes) => changePolicy(policy.id, changes)}
              onRemove={() =>
                onChange({ policies: values.policies.filter(({ id }) => id !== policy.id) })
              }
            />
          ))}
        {values.enabled && otherPolicyNames.length > 0 && (
          <Box color="text-body-secondary">
            These policies stay as they are: {otherPolicyNames.join(', ')}.
          </Box>
        )}
        {values.enabled && (
          <Button
            formAction="none"
            disabled={values.policies.length >= MAX_POLICIES}
            disabledReason="A service takes one target tracking policy for each metric."
            onClick={() =>
              onChange({ policies: [...values.policies, newPolicyDraft(values.policies)] })
            }
          >
            Add scaling policy
          </Button>
        )}
      </SpaceBetween>
    </Container>
  );
}
