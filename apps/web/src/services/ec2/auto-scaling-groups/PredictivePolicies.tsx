import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { EmptyState } from '../../../components/EmptyState';
import { formatValue } from '../ec2-format';
import { formatSeconds, PREDICTIVE_METRIC_LABELS } from './asg-format';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import { useGroupMutation, useScalingPolicies } from './auto-scaling-groups-queries';
import { createPredictivePolicyPath, editPredictivePolicyPath } from './auto-scaling-groups-routes';
import type {
  PredictiveMetricType,
  PredictiveScalingSummary,
  ScalingPolicySummary,
} from './auto-scaling-groups-types';
import { PredictivePolicyForecast } from './PredictivePolicyForecast';

const POLICY_COLUMNS = 3;
const OTHER_METRICS_LABEL = 'Custom metrics';

function metricLabel({ metricType }: PredictiveScalingSummary): string {
  if (!metricType) return OTHER_METRICS_LABEL;
  return PREDICTIVE_METRIC_LABELS[metricType as PredictiveMetricType] ?? metricType;
}

function maxCapacityText({ maxCapacityBuffer }: PredictiveScalingSummary): string {
  return maxCapacityBuffer === null
    ? 'Keep to the maximum capacity of the group'
    : `Up to ${maxCapacityBuffer} percent above the forecast capacity`;
}

interface PredictivePolicyContainerProps {
  groupName: string;
  policyName: string;
  predictive: PredictiveScalingSummary;
  onDelete: () => void;
}

function PredictivePolicyContainer({
  groupName,
  policyName,
  predictive,
  onDelete,
}: PredictivePolicyContainerProps) {
  const navigate = useNavigate();
  const hasOtherMetrics = predictive.metricType === null;
  return (
    <Container
      header={
        <Header
          variant="h3"
          actions={
            <ButtonDropdown
              ariaLabel={`Actions for ${policyName}`}
              items={[
                {
                  id: 'edit',
                  text: 'Edit',
                  disabled: hasOtherMetrics,
                  disabledReason: hasOtherMetrics
                    ? 'Playground cannot edit custom metrics.'
                    : undefined,
                },
                { id: 'delete', text: 'Delete' },
              ]}
              onItemClick={({ detail }) =>
                detail.id === 'edit'
                  ? navigate(editPredictivePolicyPath(groupName, policyName))
                  : onDelete()
              }
            >
              Actions
            </ButtonDropdown>
          }
        >
          {policyName}
        </Header>
      }
    >
      <SpaceBetween size="m">
        <KeyValuePairs
          columns={POLICY_COLUMNS}
          items={[
            {
              label: 'Scale based on forecast',
              value: predictive.scalesFromForecast ? 'On' : 'Off, forecast only',
            },
            { label: 'Metrics', value: metricLabel(predictive) },
            { label: 'Target utilization', value: formatValue(predictive.targetValue) },
            {
              label: 'Pre-launch instances',
              value: formatSeconds(predictive.schedulingBufferSeconds),
            },
            { label: 'Maximum capacity', value: maxCapacityText(predictive) },
          ]}
        />
        <PredictivePolicyForecast
          groupName={groupName}
          policyName={policyName}
          loadUnit={metricLabel(predictive)}
        />
      </SpaceBetween>
    </Container>
  );
}

/** The predictive scaling policies of the Automatic scaling tab. */
export function PredictivePolicies({ groupName }: { groupName: string }) {
  const navigate = useNavigate();
  // The dynamic policies above read the same list and report when it fails
  const { data } = useScalingPolicies(groupName);
  const [deleting, setDeleting] = useState<ScalingPolicySummary | null>(null);
  const deletion = useGroupMutation((policyName: string) =>
    autoScalingGroupsApi.deletePolicy(groupName, policyName),
  );
  if (!data) return null;
  const policies = data.filter((policy) => policy.predictive !== null);
  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            counter={`(${policies.length})`}
            description="The emulator makes the forecasts, but it never scales the group from them."
            actions={
              <Button onClick={() => navigate(createPredictivePolicyPath(groupName))}>
                Create predictive scaling policy
              </Button>
            }
          >
            Predictive scaling policies
          </Header>
        }
      >
        {policies.length === 0 ? (
          <EmptyState
            title="No predictive scaling policies"
            description="This Auto Scaling group has no predictive scaling policies."
          />
        ) : (
          <SpaceBetween size="m">
            {policies.map(
              (policy) =>
                policy.predictive && (
                  <PredictivePolicyContainer
                    key={policy.policyName}
                    groupName={groupName}
                    policyName={policy.policyName}
                    predictive={policy.predictive}
                    onDelete={() => setDeleting(policy)}
                  />
                ),
            )}
          </SpaceBetween>
        )}
      </Container>
      {deleting && (
        <DeleteResourceModal
          resourceType="scaling policy"
          name={deleting.policyName}
          deletion={deletion}
          variables={deleting.policyName}
          onDismiss={() => setDeleting(null)}
        >
          The forecast of the policy is deleted with it.
        </DeleteResourceModal>
      )}
    </>
  );
}
