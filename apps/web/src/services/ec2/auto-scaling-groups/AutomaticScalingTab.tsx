import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { MISSING_VALUE } from '../ec2-format';
import { executePolicyWhen, policyAction, policyTypeLabel } from './asg-format';
import { createScalingPolicyPath } from './auto-scaling-groups-routes';
import { useScalingPolicies } from './auto-scaling-groups-queries';
import type { AutoScalingGroupSummary, ScalingPolicySummary } from './auto-scaling-groups-types';

const POLICY_COLUMNS = 3;

function PolicyContainer({ policy }: { policy: ScalingPolicySummary }) {
  const warmup = policy.estimatedInstanceWarmup;
  return (
    <Container header={<Header variant="h3">{policy.policyName}</Header>}>
      <KeyValuePairs
        columns={POLICY_COLUMNS}
        items={[
          { label: 'Policy type', value: policyTypeLabel(policy.policyType) },
          { label: 'Enabled or disabled?', value: policy.enabled ? 'Enabled' : 'Disabled' },
          { label: 'Execute policy when', value: executePolicyWhen(policy) },
          { label: 'Take the action', value: policyAction(policy) },
          {
            label: 'Instances need',
            value:
              warmup === null
                ? MISSING_VALUE
                : `${warmup} seconds to warm up before including in metric`,
          },
          {
            label: 'Scale in',
            value: policy.targetTracking
              ? policy.targetTracking.disableScaleIn
                ? 'Disabled'
                : 'Enabled'
              : MISSING_VALUE,
          },
        ]}
      />
    </Container>
  );
}

export function AutomaticScalingTab({ group }: { group: AutoScalingGroupSummary }) {
  const navigate = useNavigate();
  const policies = useScalingPolicies(group.name);
  const createButton = (
    <Button onClick={() => navigate(createScalingPolicyPath(group.name))}>
      Create dynamic scaling policy
    </Button>
  );
  if (policies.error) {
    return (
      <ResourceErrorAlert
        error={policies.error}
        resourceLabel="scaling policies"
        onRetry={() => void policies.refetch()}
      />
    );
  }
  const items = policies.data ?? [];
  return (
    <Container
      header={
        <Header
          variant="h2"
          counter={policies.data ? `(${items.length})` : undefined}
          actions={createButton}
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
            <PolicyContainer key={policy.policyName} policy={policy} />
          ))}
        </SpaceBetween>
      )}
    </Container>
  );
}
