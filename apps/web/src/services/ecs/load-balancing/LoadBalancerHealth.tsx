import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { ec2Paths } from '../../ec2/ec2-paths';
import { useLoadBalancer } from '../../ec2/load-balancers/load-balancers-queries';
import { healthStateLabel } from '../../ec2/target-groups/target-group-format';
import type { RegisteredTarget } from '../../ec2/target-groups/target-group-types';
import { targetGroupsApi } from '../../ec2/target-groups/target-groups-api';
import {
  targetGroupQueryKeys,
  targetsPollInterval,
  useTargetGroup,
} from '../../ec2/target-groups/target-groups-queries';
import { isServiceMoving } from '../clusters/clusters-format';
import type { ServiceDetail, ServiceLoadBalancer } from '../clusters/clusters-types';

const STARTING_TASKS_POLL_INTERVAL_MS = 2000;
const HEALTHY_STATE = 'healthy';
const UNHEALTHY_STATE = 'unhealthy';

/** "1 Initial, 2 Draining": the targets that are neither healthy nor unhealthy. */
function describeOtherTargets(targets: readonly RegisteredTarget[]): string {
  const counts = new Map<string, number>();
  for (const { state } of targets) {
    if (!state || state === HEALTHY_STATE || state === UNHEALTHY_STATE) continue;
    counts.set(state, (counts.get(state) ?? 0) + 1);
  }
  if (counts.size === 0) return EMPTY_VALUE;
  return [...counts].map(([state, count]) => `${count} ${healthStateLabel(state)}`).join(', ');
}

function TargetGroupHealth({
  loadBalancer,
  isStartingTasks,
}: {
  loadBalancer: ServiceLoadBalancer;
  isStartingTasks: boolean;
}) {
  const { targetGroupName } = loadBalancer;
  const targetGroup = useTargetGroup(targetGroupName);
  const loadBalancerName = targetGroup.data?.loadBalancers[0]?.name;
  const loadBalancerDetail = useLoadBalancer(loadBalancerName ?? '', Boolean(loadBalancerName));
  const targets = useQuery<RegisteredTarget[], ApiError>({
    queryKey: targetGroupQueryKeys.targets(targetGroupName),
    queryFn: () => targetGroupsApi.listTargets(targetGroupName),
    // A task registers only once it runs, so an empty group is not final while tasks start
    refetchInterval: (query) =>
      targetsPollInterval(query.state.data) ||
      (isStartingTasks ? STARTING_TASKS_POLL_INTERVAL_MS : false),
  });
  const error = targets.error ?? targetGroup.error;

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="load balancer health"
        onRetry={() => {
          void targetGroup.refetch();
          void targets.refetch();
        }}
      />
    );
  }

  const current = targets.data ?? [];
  const countState = (state: string) => current.filter((target) => target.state === state).length;
  const healthyCount = countState(HEALTHY_STATE);
  const unhealthyCount = countState(UNHEALTHY_STATE);
  const dnsName = loadBalancerDetail.data?.dnsName;
  return (
    <KeyValuePairs
      columns={4}
      items={[
        {
          label: 'Target group',
          value: (
            <RouterLink href={ec2Paths.targetGroup(targetGroupName)}>{targetGroupName}</RouterLink>
          ),
        },
        {
          label: 'Load balancer',
          value: loadBalancerName ? (
            <RouterLink href={ec2Paths.loadBalancer(loadBalancerName)}>
              {loadBalancerName}
            </RouterLink>
          ) : (
            EMPTY_VALUE
          ),
        },
        {
          label: 'DNS name',
          value: dnsName ? <CopyableValue label="DNS name" value={dnsName} /> : EMPTY_VALUE,
        },
        {
          label: 'Container',
          value: `${loadBalancer.containerName}:${loadBalancer.containerPort ?? ''}`,
        },
        {
          label: 'Healthy targets',
          value: targets.isPending ? (
            <Spinner />
          ) : (
            <StatusIndicator type={healthyCount > 0 ? 'success' : 'stopped'}>
              {healthyCount}
            </StatusIndicator>
          ),
        },
        {
          label: 'Unhealthy targets',
          value: targets.isPending ? (
            <Spinner />
          ) : (
            <StatusIndicator type={unhealthyCount > 0 ? 'error' : 'success'}>
              {unhealthyCount}
            </StatusIndicator>
          ),
        },
        { label: 'Other targets', value: describeOtherTargets(current) },
      ]}
    />
  );
}

/** "Load balancer health" above the service's metrics; nothing without load balancing. */
export function LoadBalancerHealth({ service }: { service: ServiceDetail }) {
  if (service.loadBalancers.length === 0) return null;
  return (
    <Container header={<Header variant="h2">Load balancer health</Header>}>
      <SpaceBetween size="l">
        {service.loadBalancers.map((loadBalancer) => (
          <TargetGroupHealth
            key={loadBalancer.targetGroupArn}
            loadBalancer={loadBalancer}
            isStartingTasks={isServiceMoving(service)}
          />
        ))}
      </SpaceBetween>
    </Container>
  );
}
