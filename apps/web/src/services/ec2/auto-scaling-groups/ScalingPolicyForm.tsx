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
  toTargetTrackingChanges,
  toTargetTrackingInput,
  usedByApplicationLoadBalancer,
  validateTargetTracking,
  type TargetTrackingDraft,
} from './asg-forms';
import { policyTypeLabel } from './asg-format';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import type { AutoScalingGroupSummary, TargetGroupOption } from './auto-scaling-groups-types';
import {
  hasAlarmPolicyErrors,
  toAlarmPolicyChanges,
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
  /** The alarms that run the policy, as the page loaded them. */
  alarmNames?: readonly string[];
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
  alarmNames = [],
  takenNames,
  targetGroups,
}: ScalingPolicyFormProps) {
  const navigate = useNavigate();
  const [type, setType] = useState<PolicyFormType>(initialType);
  // Kept as loaded: an edit sends only what the user changed since then
  const [loadedTracking] = useState(initialTracking);
  const [loadedAlarmPolicy] = useState(initialAlarmPolicy);
  const [tracking, setTracking] = useState(loadedTracking);
  const [alarmPolicy, setAlarmPolicy] = useState(loadedAlarmPolicy);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const groupPath = ec2Paths.autoScalingGroup(group.name);
  const isTracking = type === TARGET_TRACKING;
  const policyName = (isTracking ? tracking.policyName : alarmPolicy.policyName).trim();
  const { save, isSaving } = useGroupChange({
    change: () => {
      if (isEdit) {
        const changes =
          type === TARGET_TRACKING
            ? toTargetTrackingChanges(tracking, loadedTracking)
            : toAlarmPolicyChanges(type, alarmPolicy, loadedAlarmPolicy);
        return autoScalingGroupsApi.updatePolicy(group.name, policyName, changes);
      }
      return autoScalingGroupsApi.createPolicy(
        group.name,
        type === TARGET_TRACKING
          ? toTargetTrackingInput(tracking)
          : toAlarmPolicyInput(type, alarmPolicy),
      );
    },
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
    const isInvalid =
      type === TARGET_TRACKING
        ? hasErrors(trackingErrors)
        : hasAlarmPolicyErrors(
            validateAlarmPolicy(type, alarmPolicy, { isNew: !isEdit, takenNames }),
          );
    if (!isInvalid) save();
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
                  isSubmitted
                    ? validateAlarmPolicy(type, alarmPolicy, { isNew: !isEdit, takenNames })
                    : { steps: [] }
                }
                isNameFixed={isEdit}
                otherAlarmNames={alarmNames.filter(
                  (name) => name !== loadedAlarmPolicy.alarmName && name !== alarmPolicy.alarmName,
                )}
                onChange={setAlarmPolicy}
              />
            )}
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
