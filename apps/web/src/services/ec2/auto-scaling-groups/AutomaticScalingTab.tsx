import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { MISSING_VALUE } from '../ec2-format';
import {
  alarmConditionText,
  policyActions,
  policyTypeLabel,
  targetTrackingText,
} from './asg-format';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import { createScalingPolicyPath, editScalingPolicyPath } from './auto-scaling-groups-routes';
import {
  useGroupMutation,
  useScalingAlarms,
  useScalingPolicies,
} from './auto-scaling-groups-queries';
import type {
  AutoScalingGroupSummary,
  ScalingAlarmOption,
  ScalingPolicySummary,
} from './auto-scaling-groups-types';
import { ExecutePolicyModal } from './ExecutePolicyModal';
import { PredictivePolicies } from './PredictivePolicies';
import { ScheduledActions } from './ScheduledActions';
import { useGroupChange } from './use-group-change';

const POLICY_COLUMNS = 3;

type PolicyAction = 'edit' | 'enable' | 'disable' | 'execute' | 'delete';

function policyMenu(policy: ScalingPolicySummary): ButtonDropdownProps.Items {
  const isCustomized = policy.targetTracking?.customizedMetric ?? false;
  let executeReason: string | undefined;
  if (policy.targetTracking) executeReason = 'A target tracking policy runs only by itself.';
  else if (!policy.enabled) executeReason = 'Enable the policy to execute it.';
  return [
    {
      id: 'edit',
      text: 'Edit',
      disabled: isCustomized,
      disabledReason: isCustomized ? 'Playground cannot edit a customized metric.' : undefined,
    },
    policy.enabled ? { id: 'disable', text: 'Disable' } : { id: 'enable', text: 'Enable' },
    {
      id: 'execute',
      text: 'Execute',
      disabled: executeReason !== undefined,
      disabledReason: executeReason,
    },
    { id: 'delete', text: 'Delete' },
  ];
}

interface PolicyConditionProps {
  policy: ScalingPolicySummary;
  alarm: ScalingAlarmOption | undefined;
}

function PolicyCondition({ policy, alarm }: PolicyConditionProps) {
  if (policy.targetTracking) return <>{targetTrackingText(policy.targetTracking)}</>;
  if (policy.alarmNames.length === 0) return <>{MISSING_VALUE}</>;
  return (
    <SpaceBetween size="xxxs">
      <AlarmLinks alarmNames={policy.alarmNames} />
      {alarm && <Box>breaches the alarm threshold: {alarmConditionText(alarm)}</Box>}
    </SpaceBetween>
  );
}

function AlarmLinks({ alarmNames }: { alarmNames: readonly string[] }) {
  return (
    <SpaceBetween size="xxxs">
      {alarmNames.map((alarmName) => (
        <RouterLink key={alarmName} href={cloudwatchPaths.alarm(alarmName)}>
          {alarmName}
        </RouterLink>
      ))}
    </SpaceBetween>
  );
}

/** Simple scaling waits for its cooldown, the other types for the warmup of the instances. */
function waitItem(policy: ScalingPolicySummary): { label: string; value: string } {
  if (policy.policyType === 'SimpleScaling') {
    return {
      label: 'And then wait',
      value:
        policy.cooldown === null
          ? MISSING_VALUE
          : `${policy.cooldown} seconds before allowing another scaling activity`,
    };
  }
  const warmup = policy.estimatedInstanceWarmup;
  return {
    label: 'Instances need',
    value:
      warmup === null ? MISSING_VALUE : `${warmup} seconds to warm up before including in metric`,
  };
}

interface PolicyContainerProps extends PolicyConditionProps {
  isBusy: boolean;
  onAction: (action: PolicyAction) => void;
}

function PolicyContainer({ policy, alarm, isBusy, onAction }: PolicyContainerProps) {
  const actions = policyActions(policy, alarm);
  return (
    <Container
      header={
        <Header
          variant="h3"
          actions={
            <ButtonDropdown
              items={policyMenu(policy)}
              loading={isBusy}
              ariaLabel={`Actions for ${policy.policyName}`}
              onItemClick={({ detail }) => onAction(detail.id as PolicyAction)}
            >
              Actions
            </ButtonDropdown>
          }
        >
          {policy.policyName}
        </Header>
      }
    >
      <KeyValuePairs
        columns={POLICY_COLUMNS}
        items={[
          { label: 'Policy type', value: policyTypeLabel(policy.policyType) },
          { label: 'Enabled or disabled?', value: policy.enabled ? 'Enabled' : 'Disabled' },
          {
            label: 'Execute policy when',
            value: <PolicyCondition policy={policy} alarm={alarm} />,
          },
          {
            label: 'Take the action',
            value:
              actions.length === 0 ? (
                MISSING_VALUE
              ) : (
                <SpaceBetween size="xxxs">
                  {actions.map((action) => (
                    <Box key={action}>{action}</Box>
                  ))}
                </SpaceBetween>
              ),
          },
          waitItem(policy),
          ...(policy.targetTracking
            ? [
                {
                  label: 'Scale in',
                  value: policy.targetTracking.disableScaleIn ? 'Disabled' : 'Enabled',
                },
                {
                  label: 'CloudWatch alarms',
                  value:
                    policy.alarmNames.length > 0 ? (
                      <AlarmLinks alarmNames={policy.alarmNames} />
                    ) : (
                      MISSING_VALUE
                    ),
                },
              ]
            : []),
        ]}
      />
    </Container>
  );
}

interface EnabledChange {
  policyName: string;
  enabled: boolean;
}

function DynamicScalingPolicies({ group }: { group: AutoScalingGroupSummary }) {
  const navigate = useNavigate();
  const policies = useScalingPolicies(group.name);
  // Only the descriptions need the alarms, so the list does not wait for them
  const alarms = useScalingAlarms();
  const [dialog, setDialog] = useState<{
    type: 'execute' | 'delete';
    policy: ScalingPolicySummary;
  } | null>(null);
  const [changingName, setChangingName] = useState<string | null>(null);
  const deletion = useGroupMutation((policyName: string) =>
    autoScalingGroupsApi.deletePolicy(group.name, policyName),
  );
  const enabling = useGroupChange({
    change: ({ policyName, enabled }: EnabledChange) =>
      autoScalingGroupsApi.setPolicyEnabled(group.name, policyName, enabled),
    success: ({ policyName, enabled }) =>
      `Successfully ${enabled ? 'enabled' : 'disabled'} scaling policy ${policyName}.`,
    failure: 'Failed to change the scaling policy',
    onDone: () => undefined,
  });
  const alarmOf = (policy: ScalingPolicySummary) =>
    alarms.data?.find((alarm) => policy.alarmNames.includes(alarm.alarmName));

  function act(action: PolicyAction, policy: ScalingPolicySummary): void {
    if (action === 'edit') navigate(editScalingPolicyPath(group.name, policy.policyName));
    else if (action === 'execute' || action === 'delete') setDialog({ type: action, policy });
    else {
      setChangingName(policy.policyName);
      enabling.save({ policyName: policy.policyName, enabled: action === 'enable' });
    }
  }

  if (policies.error) {
    return (
      <ResourceErrorAlert
        error={policies.error}
        resourceLabel="scaling policies"
        onRetry={() => void policies.refetch()}
      />
    );
  }
  const items = (policies.data ?? []).filter((policy) => policy.predictive === null);
  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            counter={policies.data ? `(${items.length})` : undefined}
            actions={
              <Button onClick={() => navigate(createScalingPolicyPath(group.name))}>
                Create dynamic scaling policy
              </Button>
            }
          >
            Dynamic scaling policies
          </Header>
        }
      >
        {items.length === 0 ? (
          <EmptyState
            title={policies.isPending ? 'Loading scaling policies' : 'No dynamic scaling policies'}
            description={
              policies.isPending ? '' : 'This Auto Scaling group has no dynamic scaling policies.'
            }
          />
        ) : (
          <SpaceBetween size="m">
            {items.map((policy) => (
              <PolicyContainer
                key={policy.policyName}
                policy={policy}
                alarm={alarmOf(policy)}
                isBusy={enabling.isSaving && changingName === policy.policyName}
                onAction={(action) => act(action, policy)}
              />
            ))}
          </SpaceBetween>
        )}
      </Container>
      {dialog?.type === 'execute' && (
        <ExecutePolicyModal
          groupName={group.name}
          policy={dialog.policy}
          alarm={alarmOf(dialog.policy)}
          onDismiss={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'delete' && (
        <DeleteResourceModal
          resourceType="scaling policy"
          name={dialog.policy.policyName}
          deletion={deletion}
          variables={dialog.policy.policyName}
          onDismiss={() => setDialog(null)}
        >
          {dialog.policy.targetTracking
            ? 'The CloudWatch alarms of the policy are deleted with it.'
            : 'The CloudWatch alarm that runs the policy stays.'}
        </DeleteResourceModal>
      )}
    </>
  );
}

/** The Automatic scaling tab. */
export function AutomaticScalingTab({ group }: { group: AutoScalingGroupSummary }) {
  return (
    <SpaceBetween size="l">
      <DynamicScalingPolicies group={group} />
      <PredictivePolicies groupName={group.name} />
      <ScheduledActions group={group} />
    </SpaceBetween>
  );
}
