import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import {
  isInstanceTransitional,
  lightsailQueryKeys,
  pollWhile,
  useLightsailMutation,
} from '../lightsail-queries';
import type { InstanceSummary } from '../lightsail-types';
import { instancesApi } from './instances-api';
import type {
  AutoSnapshot,
  AutoSnapshotSetting,
  CreateInstancesInput,
  FirewallRule,
  FirewallRuleState,
  InstanceAccessInfo,
  InstanceAction,
  InstanceDetail,
  InstanceOperation,
  InstanceSnapshotSummary,
  KeyPairSummary,
  KeyPairWithPrivateKey,
  StaticIpSummary,
} from './instances-types';

const TRANSITIONAL_SNAPSHOT_STATES = new Set(['pending']);

// The instance pages import it from here; the set itself lives with useInstances
export { isInstanceTransitional };

// Sub-resources sit under the instance's own key, so invalidating the instances refreshes them
export const instancesQueryKeys = {
  ports: (name: string) => [...lightsailQueryKeys.instance(name), 'ports'] as const,
  accessDetails: (name: string) =>
    [...lightsailQueryKeys.instance(name), 'access-details'] as const,
  operations: (name: string) => [...lightsailQueryKeys.instance(name), 'operations'] as const,
  autoSnapshots: (name: string) =>
    [...lightsailQueryKeys.instance(name), 'auto-snapshots'] as const,
  instanceSnapshots: [...lightsailQueryKeys.snapshots, 'instance'] as const,
  instanceSnapshot: (name: string) => [...lightsailQueryKeys.snapshots, 'instance', name] as const,
};

/** Pass enabled false while the instance is being deleted, so its page does not refetch a 404. */
export function useInstance(
  name: string,
  enabled = true,
): UseQueryResult<InstanceDetail, ApiError> {
  return useQuery<InstanceDetail, ApiError>({
    queryKey: lightsailQueryKeys.instance(name),
    queryFn: () => instancesApi.getInstance(name),
    enabled,
    refetchInterval: pollWhile((instance: InstanceDetail) =>
      isInstanceTransitional(instance.state),
    ),
  });
}

export function useAccessDetails(name: string): UseQueryResult<InstanceAccessInfo, ApiError> {
  return useQuery<InstanceAccessInfo, ApiError>({
    queryKey: instancesQueryKeys.accessDetails(name),
    queryFn: () => instancesApi.getAccessDetails(name),
  });
}

export function useInstancePorts(name: string): UseQueryResult<FirewallRuleState[], ApiError> {
  return useQuery<FirewallRuleState[], ApiError>({
    queryKey: instancesQueryKeys.ports(name),
    queryFn: () => instancesApi.getPorts(name),
  });
}

export function useInstanceOperations(name: string): UseQueryResult<InstanceOperation[], ApiError> {
  return useQuery<InstanceOperation[], ApiError>({
    queryKey: instancesQueryKeys.operations(name),
    queryFn: () => instancesApi.listOperations(name),
  });
}

export function useAutoSnapshots(name: string): UseQueryResult<AutoSnapshot[], ApiError> {
  return useQuery<AutoSnapshot[], ApiError>({
    queryKey: instancesQueryKeys.autoSnapshots(name),
    queryFn: () => instancesApi.listAutoSnapshots(name),
  });
}

export function useKeyPairs(): UseQueryResult<KeyPairSummary[], ApiError> {
  return useQuery<KeyPairSummary[], ApiError>({
    queryKey: lightsailQueryKeys.keyPairs,
    queryFn: instancesApi.listKeyPairs,
  });
}

export function useStaticIps(): UseQueryResult<StaticIpSummary[], ApiError> {
  return useQuery<StaticIpSummary[], ApiError>({
    queryKey: lightsailQueryKeys.staticIps,
    queryFn: instancesApi.listStaticIps,
  });
}

export function useInstanceSnapshots(): UseQueryResult<InstanceSnapshotSummary[], ApiError> {
  return useQuery<InstanceSnapshotSummary[], ApiError>({
    queryKey: instancesQueryKeys.instanceSnapshots,
    queryFn: instancesApi.listInstanceSnapshots,
    refetchInterval: pollWhile((snapshots: InstanceSnapshotSummary[]) =>
      snapshots.some((snapshot) => TRANSITIONAL_SNAPSHOT_STATES.has(snapshot.state)),
    ),
  });
}

/** A snapshot to create instances from; pass null to skip the query. */
export function useInstanceSnapshot(
  name: string | null,
): UseQueryResult<InstanceSnapshotSummary, ApiError> {
  return useQuery<InstanceSnapshotSummary, ApiError>({
    queryKey: instancesQueryKeys.instanceSnapshot(name ?? ''),
    queryFn: () => instancesApi.getInstanceSnapshot(name ?? ''),
    enabled: name !== null,
    refetchInterval: pollWhile((snapshot: InstanceSnapshotSummary) =>
      TRANSITIONAL_SNAPSHOT_STATES.has(snapshot.state),
    ),
  });
}

export function useCreateInstances(): UseMutationResult<
  InstanceSummary[],
  ApiError,
  CreateInstancesInput
> {
  return useLightsailMutation(instancesApi.createInstances, [lightsailQueryKeys.instances], {
    changesCount: true,
  });
}

// Deleting an instance detaches its disks and static IP
export function useDeleteInstance(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(
    instancesApi.deleteInstance,
    [lightsailQueryKeys.instances, lightsailQueryKeys.disks, lightsailQueryKeys.staticIps],
    { changesCount: true },
  );
}

export function useInstanceAction(): UseMutationResult<
  void,
  ApiError,
  { name: string; action: InstanceAction }
> {
  return useLightsailMutation(instancesApi.runAction, [lightsailQueryKeys.instances]);
}

export function usePutPorts(): UseMutationResult<
  void,
  ApiError,
  { name: string; ports: FirewallRule[] }
> {
  return useLightsailMutation(instancesApi.putPorts, [lightsailQueryKeys.instances]);
}

export function useSetAutoSnapshot(): UseMutationResult<
  void,
  ApiError,
  { name: string; setting: AutoSnapshotSetting }
> {
  return useLightsailMutation(instancesApi.setAutoSnapshot, [lightsailQueryKeys.instances]);
}

export function useCreateKeyPair(): UseMutationResult<KeyPairWithPrivateKey, ApiError, string> {
  return useLightsailMutation(instancesApi.createKeyPair, [lightsailQueryKeys.keyPairs]);
}

export function useImportKeyPair(): UseMutationResult<
  KeyPairSummary,
  ApiError,
  { keyPairName: string; publicKey: string }
> {
  return useLightsailMutation(instancesApi.importKeyPair, [lightsailQueryKeys.keyPairs]);
}

export function useDownloadDefaultKeyPair(): UseMutationResult<
  KeyPairWithPrivateKey,
  ApiError,
  void
> {
  return useLightsailMutation(
    () => instancesApi.downloadDefaultKeyPair(),
    [lightsailQueryKeys.keyPairs],
  );
}

export function useDeleteKeyPair(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(instancesApi.deleteKeyPair, [lightsailQueryKeys.keyPairs]);
}

export function useAllocateStaticIp(): UseMutationResult<StaticIpSummary, ApiError, string> {
  return useLightsailMutation(instancesApi.allocateStaticIp, [lightsailQueryKeys.staticIps]);
}

// The instance's public IP changes with both, so the instances refresh too
export function useAttachStaticIp(): UseMutationResult<
  void,
  ApiError,
  { staticIpName: string; instanceName: string }
> {
  return useLightsailMutation(instancesApi.attachStaticIp, [
    lightsailQueryKeys.staticIps,
    lightsailQueryKeys.instances,
  ]);
}

export function useDetachStaticIp(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(instancesApi.detachStaticIp, [
    lightsailQueryKeys.staticIps,
    lightsailQueryKeys.instances,
  ]);
}

export function useCreateInstanceSnapshot(): UseMutationResult<
  InstanceSnapshotSummary,
  ApiError,
  { instanceName: string; snapshotName: string }
> {
  return useLightsailMutation(instancesApi.createInstanceSnapshot, [lightsailQueryKeys.snapshots]);
}

export function useDeleteInstanceSnapshot(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(instancesApi.deleteInstanceSnapshot, [lightsailQueryKeys.snapshots]);
}
