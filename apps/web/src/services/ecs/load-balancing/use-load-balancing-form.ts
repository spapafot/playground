import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { loadBalancersApi } from '../../ec2/load-balancers/load-balancers-api';
import { loadBalancerQueryKeys } from '../../ec2/load-balancers/load-balancers-queries';
import type {
  ListenerSummary,
  LoadBalancerSummary,
  RuleSummary,
} from '../../ec2/load-balancers/load-balancer-types';
import { securityGroupsApi } from '../../ec2/security-groups/security-groups-api';
import { securityGroupQueryKeys } from '../../ec2/security-groups/security-groups-queries';
import { useSubnets } from '../../ec2/shared/network-queries';
import type { TargetGroupSummary } from '../../ec2/target-groups/target-group-types';
import { targetGroupsApi } from '../../ec2/target-groups/target-groups-api';
import { targetGroupQueryKeys } from '../../ec2/target-groups/target-groups-queries';
import type { TaskDefinitionContainer } from '../clusters/clusters-types';
import {
  admitsPort,
  changeLoadBalancing,
  DEFAULT_LOAD_BALANCING,
  hasLoadBalancingErrors,
  oneSubnetPerZone,
  toContainerPortOptions,
  toLoadBalancingInput,
  validateLoadBalancing,
  type LoadBalancingErrors,
  type LoadBalancingInput,
  type LoadBalancingLookups,
  type LoadBalancingValues,
} from './load-balancing-model';

interface LoadBalancingSource {
  containers: readonly TaskDefinitionContainer[];
  /** null while the form's networking is still loading. */
  vpcId: string | null;
  subnetIds: readonly string[];
  securityGroupIds: readonly string[];
  /** What an update starts with; a new service starts with no grace period. */
  gracePeriodSeconds?: number | null;
}

/** The state of one list behind a select, for its loading and error props. */
export type LookupQuery = Pick<UseQueryResult<unknown, ApiError>, 'isPending' | 'error'> & {
  refetch: () => unknown;
};

export interface LoadBalancingForm {
  values: LoadBalancingValues;
  change: (changes: Partial<LoadBalancingValues>) => void;
  lookups: LoadBalancingLookups;
  queries: {
    loadBalancers: LookupQuery;
    targetGroups: LookupQuery;
    listeners: LookupQuery;
  };
  /** True once the chosen security groups are known to keep the load balancer out. */
  isPortBlocked: boolean;
  /** The errors to show: none until the first submit. */
  errors: (hasSubmitted: boolean) => LoadBalancingErrors;
  isValid: () => boolean;
  toInput: () => LoadBalancingInput | undefined;
}

/** Whether none of the groups lets the port in; false while a group is still loading. */
function usePortBlocked(groupIds: readonly string[], port: number | undefined): boolean {
  const groups = useQueries({
    queries: groupIds.map((groupId) => ({
      queryKey: securityGroupQueryKeys.detail(groupId),
      queryFn: () => securityGroupsApi.getSecurityGroup(groupId),
      enabled: port !== undefined,
    })),
  });
  if (port === undefined || groups.length === 0) return false;
  return groups.every(({ data }) => data !== undefined && !admitsPort(data.inboundRules, port));
}

/** The state of "Load balancing"; its lists load only once load balancing is turned on. */
export function useLoadBalancingForm(source: LoadBalancingSource): LoadBalancingForm {
  const [stored, setStored] = useState<LoadBalancingValues>(() => ({
    ...DEFAULT_LOAD_BALANCING,
    gracePeriod: String(source.gracePeriodSeconds ?? DEFAULT_LOAD_BALANCING.gracePeriod),
  }));
  const { enabled } = stored;
  const loadBalancerName =
    stored.loadBalancerMode === 'existing' ? (stored.loadBalancerName ?? '') : '';
  const listenerId = stored.listenerMode === 'existing' ? (stored.listenerId ?? '') : '';

  const loadBalancers = useQuery<LoadBalancerSummary[], ApiError>({
    queryKey: loadBalancerQueryKeys.list,
    queryFn: loadBalancersApi.listLoadBalancers,
    enabled,
  });
  const targetGroups = useQuery<TargetGroupSummary[], ApiError>({
    queryKey: targetGroupQueryKeys.list,
    queryFn: targetGroupsApi.listTargetGroups,
    enabled,
  });
  const listeners = useQuery<ListenerSummary[], ApiError>({
    queryKey: loadBalancerQueryKeys.listeners(loadBalancerName),
    queryFn: () => loadBalancersApi.listListeners(loadBalancerName),
    enabled: enabled && loadBalancerName !== '',
  });
  const rules = useQuery<RuleSummary[], ApiError>({
    queryKey: loadBalancerQueryKeys.rules(loadBalancerName, listenerId),
    queryFn: () => loadBalancersApi.listRules(loadBalancerName, listenerId),
    enabled: enabled && loadBalancerName !== '' && listenerId !== '',
  });
  const subnets = useSubnets(source.vpcId ?? undefined);

  const containerPorts = toContainerPortOptions(source.containers);
  const containerPort =
    containerPorts.find((option) => option.value === stored.containerPort) ?? containerPorts[0];
  // The first port is chosen until the user picks one, also after another revision is chosen
  const values = { ...stored, containerPort: containerPort?.value ?? null };
  const isPortBlocked = usePortBlocked(
    source.securityGroupIds,
    enabled ? containerPort?.containerPort : undefined,
  );
  const lookups: LoadBalancingLookups = {
    containerPorts,
    loadBalancers: loadBalancers.data ?? [],
    targetGroups: targetGroups.data ?? [],
    listeners: listeners.data ?? [],
    rules: rules.data ?? [],
    vpcId: source.vpcId,
    loadBalancerSubnetIds: oneSubnetPerZone(subnets.data ?? [], source.subnetIds),
    securityGroupIds: source.securityGroupIds,
  };

  return {
    values,
    change: (changes) => setStored((current) => changeLoadBalancing(current, changes)),
    lookups,
    queries: { loadBalancers, targetGroups, listeners },
    isPortBlocked,
    errors: (hasSubmitted) => (hasSubmitted ? validateLoadBalancing(values, lookups) : {}),
    isValid: () => !hasLoadBalancingErrors(validateLoadBalancing(values, lookups)),
    toInput: () => toLoadBalancingInput(values, lookups),
  };
}
