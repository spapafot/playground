import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { ec2Paths } from '../ec2-paths';
import { AlarmPolicyFields } from './AlarmPolicyFields';
import {
  hasErrors,
  toTargetTrackingInput,
  usedByApplicationLoadBalancer,
  validateTargetTracking,
  type TargetTrackingDraft,
} from './asg-forms';
import { policyTypeLabel } from './asg-format';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import type {
  AutoScalingGroupSummary,
  ScalingPolicyInput,
  TargetGroupOption,
} from './auto-scaling-groups-types';
import {
  hasAlarmPolicyErrors,
  toAlarmPolicyInput,
  validateAlarmPolicy,
  type AlarmPolicyDraft,
  type AlarmPolicyType,
} from './scaling-policy-forms';
import { TargetTrackingFields } from './TargetTrackingFields';
import { useGroupChange } from './use-group-change';

const TARGET_TRACKING = 'TargetTrackingScaling';
export type PolicyFormType = typeof TARGET_TRACKING | AlarmPolicyType;

const POLICY_TYPE_OPTIONS = [TARGET_TRACKING, 'StepScaling', 'SimpleScaling'].map((value) => ({
  value,
  label: policyTypeLabel(value),
}));

interface ScalingPolicyFormProps {
  group: AutoScalingGroupSummary;
  isEdit: boolean;
  initialType: PolicyFormType;
  initialTracking: TargetTrackingDraft;
  initialAlarmPolicy: AlarmPolicyDraft;
  /** Names that a new policy cannot take. */
  takenNames: readonly string[];
  targetGroups: readonly TargetGroupOption[];
}

/** Create and Edit dynamic scaling policy. The two kinds of settings have a draft each. */
export function ScalingPolicyForm({
  group,
  isEdit,
  initialType,
  initialTracking,
  initialAlarmPolicy,
  takenNames,
  targetGroups,
}: ScalingPolicyFormProps) {
  const navigate = useNavigate();
  const [type, setType] = useState<PolicyFormType>(initialType);
  const [tracking, setTracking] = useState(initialTracking);
  const [alarmPolicy, setAlarmPolicy] = useState(initialAlarmPolicy);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const groupPath = ec2Paths.autoScalingGroup(group.name);
  const isTracking = type === TARGET_TRACKING;
  const policyName = (isTracking ? tracking.policyName : alarmPolicy.policyName).trim();
  const { save, isSaving } = useGroupChange({
    change: (input: ScalingPolicyInput) =>
      isEdit
        ? autoScalingGroupsApi.updatePolicy(group.name, input)
        : autoScalingGroupsApi.createPolicy(group.name, input),
    success: `Successfully ${isEdit ? 'updated' : 'created'} scaling policy ${policyName}.`,
    failure: `Failed to ${isEdit ? 'update' : 'create'} scaling policy ${policyName}`,
    onDone: () => navigate(groupPath),
  });
  const title = isEdit ? 'Edit dynamic scaling policy' : 'Create dynamic scaling policy';
  const eligibleTargetGroups = targetGroups.filter(
    (targetGroup) =>
      group.targetGroupArns.includes(targetGroup.targetGroupArn) &&
      usedByApplicationLoadBalancer(targetGroup),
  );
  const trackingErrors = validateTargetTracking(tracking, takenNames);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (type === TARGET_TRACKING) {
      if (!hasErrors(trackingErrors)) save(toTargetTrackingInput(tracking));
      return;
    }
    if (!hasAlarmPolicyErrors(validateAlarmPolicy(type, alarmPolicy, takenNames))) {
      save(toAlarmPolicyInput(type, alarmPolicy));
    }
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic={title} />}>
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
        <Container header={<Header variant="h2">Dynamic scaling policy</Header>}>
          <SpaceBetween size="l">
            <FormField label="Policy type">
              <Select
                // Another type is another policy: the old settings do not carry over
                disabled={isEdit}
                options={POLICY_TYPE_OPTIONS}
                selectedOption={POLICY_TYPE_OPTIONS.find((option) => option.value === type) ?? null}
                onChange={({ detail }) => {
                  setType(detail.selectedOption.value as PolicyFormType);
                  setIsSubmitted(false);
                }}
              />
            </FormField>
            {type === TARGET_TRACKING ? (
              <TargetTrackingFields
                draft={tracking}
                errors={isSubmitted ? trackingErrors : {}}
                targetGroups={eligibleTargetGroups}
                isNameFixed={isEdit}
                onChange={(changes) => setTracking((current) => ({ ...current, ...changes }))}
              />
            ) : (
              <AlarmPolicyFields
                type={type}
                draft={alarmPolicy}
                errors={
                  isSubmitted ? validateAlarmPolicy(type, alarmPolicy, takenNames) : { steps: [] }
                }
                isNameFixed={isEdit}
                onChange={setAlarmPolicy}
              />
            )}
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
