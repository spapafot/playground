import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound, type ApiError } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { NotEditablePage } from '../components/NotEditablePage';
import { ec2Paths } from '../ec2-paths';
import { createTargetTrackingDraft } from './asg-forms';
import {
  useAutoScalingGroup,
  useScalingAlarms,
  useScalingPolicies,
  useTargetGroupOptions,
} from './auto-scaling-groups-queries';
import type { AutoScalingGroupSummary, ScalingPolicySummary } from './auto-scaling-groups-types';
import {
  createAlarmPolicyDraft,
  scalesBothWays,
  toAlarmPolicyDraft,
  toTargetTrackingDraft,
} from './scaling-policy-forms';
import { ScalingPolicyForm, type PolicyFormType } from './ScalingPolicyForm';

const EDITABLE_POLICY_TYPES = ['TargetTrackingScaling', 'StepScaling', 'SimpleScaling'];

interface GroupLoaderProps {
  name: string;
  children: (group: AutoScalingGroupSummary) => ReactNode;
}

/** The group of a policy form, or why it cannot be shown. */
export function GroupLoader({ name, children }: GroupLoaderProps) {
  const group = useAutoScalingGroup(name);
  if (group.isPending) return <LoadingState text="Loading Auto Scaling group" />;
  if (group.error) {
    return isNotFound(group.error) ? (
      <NotFoundState
        title="Auto Scaling group not found"
        message={`The Auto Scaling group ${name} does not exist.`}
        backHref={ec2Paths.autoScalingGroups}
        backText="Go to Auto Scaling groups"
      />
    ) : (
      <ResourceErrorAlert
        error={group.error}
        resourceLabel="Auto Scaling group"
        onRetry={() => void group.refetch()}
      />
    );
  }
  return <>{children(group.data)}</>;
}

export function CreateScalingPolicyPage() {
  const { autoScalingGroupName = '' } = useParams();
  const policies = useScalingPolicies(autoScalingGroupName);
  const targetGroups = useTargetGroupOptions();
  return (
    <GroupLoader name={autoScalingGroupName}>
      {(group) => (
        <ScalingPolicyForm
          group={group}
          isEdit={false}
          initialType="TargetTrackingScaling"
          initialTracking={createTargetTrackingDraft()}
          initialAlarmPolicy={createAlarmPolicyDraft()}
          takenNames={(policies.data ?? []).map((policy) => policy.policyName)}
          targetGroups={targetGroups.data ?? []}
        />
      )}
    </GroupLoader>
  );
}

/** Why the form would change more than the user does; undefined for a policy that it can show. */
function uneditableReasonOf(policy: ScalingPolicySummary): string | undefined {
  if (policy.targetTracking?.customizedMetric) {
    return 'The policy tracks a customized metric. The form offers predefined metrics only, so a change here would replace the metric.';
  }
  if (scalesBothWays(policy)) {
    return 'Some steps of the policy add capacity and others remove it. The form has one action for all steps, so a change here would turn some of them around.';
  }
  return undefined;
}

function EditPolicyLoader({ group }: { group: AutoScalingGroupSummary }) {
  const { policyName = '' } = useParams();
  const policies = useScalingPolicies(group.name);
  const alarms = useScalingAlarms();
  const targetGroups = useTargetGroupOptions();
  // The form starts from the alarm's threshold and the target group, so it waits for both
  const queries: Array<UseQueryResult<unknown, ApiError>> = [policies, alarms, targetGroups];
  const failed = queries.find((query) => query.error);
  if (failed?.error) {
    return (
      <ResourceErrorAlert
        error={failed.error}
        resourceLabel="scaling policy"
        onRetry={() => void failed.refetch()}
      />
    );
  }
  if (!policies.data || !alarms.data || !targetGroups.data) {
    return <LoadingState text="Loading scaling policy" />;
  }
  const policy = policies.data.find((candidate) => candidate.policyName === policyName);
  if (!policy || !EDITABLE_POLICY_TYPES.includes(policy.policyType ?? '')) {
    return (
      <NotFoundState
        title="Dynamic scaling policy not found"
        message={`The Auto Scaling group ${group.name} has no dynamic scaling policy ${policyName}.`}
        backHref={ec2Paths.autoScalingGroup(group.name)}
        backText={`Go to ${group.name}`}
      />
    );
  }
  const uneditableReason = uneditableReasonOf(policy);
  if (uneditableReason) {
    return (
      <NotEditablePage
        title="Edit dynamic scaling policy"
        header="This policy can't be edited here"
        reason={uneditableReason}
        backHref={ec2Paths.autoScalingGroup(group.name)}
        backText={`Go to ${group.name}`}
      />
    );
  }
  const alarm = alarms.data.find((option) => policy.alarmNames.includes(option.alarmName));
  return (
    <ScalingPolicyForm
      group={group}
      isEdit
      initialType={policy.policyType as PolicyFormType}
      initialTracking={toTargetTrackingDraft(policy, targetGroups.data)}
      initialAlarmPolicy={toAlarmPolicyDraft(policy, alarm)}
      alarmNames={policy.alarmNames}
      takenNames={[]}
      targetGroups={targetGroups.data}
    />
  );
}

export function EditScalingPolicyPage() {
  const { autoScalingGroupName = '' } = useParams();
  return (
    <GroupLoader name={autoScalingGroupName}>
      {(group) => <EditPolicyLoader group={group} />}
    </GroupLoader>
  );
}
