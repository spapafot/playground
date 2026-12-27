import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { lightsailApi } from './lightsail-api';
import type {
  BlueprintSummary,
  BucketBundle,
  CertificateSummary,
  ContainerPower,
  DatabaseBlueprint,
  DatabaseBundle,
  DiskSummary,
  DistributionPlan,
  InstanceBundle,
  InstanceSummary,
  LightsailTagInput,
  RegionInfo,
} from './lightsail-types';

/**
 * Every Lightsail query key, so areas invalidate each other's lists the same way. A resource's
 * own key sits under its list key, so invalidating the list (without exact) refreshes it too.
 */
export const lightsailQueryKeys = {
  all: ['lightsail'] as const,
  catalog: (name: string) => ['lightsail', 'catalog', name] as const,
  instances: ['lightsail', 'instances'] as const,
  instance: (name: string) => ['lightsail', 'instances', name] as const,
  keyPairs: ['lightsail', 'key-pairs'] as const,
  staticIps: ['lightsail', 'static-ips'] as const,
  staticIp: (name: string) => ['lightsail', 'static-ips', name] as const,
  databases: ['lightsail', 'databases'] as const,
  database: (name: string) => ['lightsail', 'databases', name] as const,
  containerServices: ['lightsail', 'container-services'] as const,
  containerService: (name: string) => ['lightsail', 'container-services', name] as const,
  buckets: ['lightsail', 'buckets'] as const,
  bucket: (name: string) => ['lightsail', 'buckets', name] as const,
  disks: ['lightsail', 'disks'] as const,
  disk: (name: string) => ['lightsail', 'disks', name] as const,
  loadBalancers: ['lightsail', 'load-balancers'] as const,
  loadBalancer: (name: string) => ['lightsail', 'load-balancers', name] as const,
  distributions: ['lightsail', 'distributions'] as const,
  distribution: (name: string) => ['lightsail', 'distributions', name] as const,
  certificates: ['lightsail', 'certificates'] as const,
  webAddresses: ['lightsail', 'web-addresses'] as const,
  domains: ['lightsail', 'domains'] as const,
  domain: (name: string) => ['lightsail', 'domains', name] as const,
  snapshots: ['lightsail', 'snapshots'] as const,
  exports: ['lightsail', 'exports'] as const,
  alarms: ['lightsail', 'alarms'] as const,
  contactMethods: ['lightsail', 'contact-methods'] as const,
};

/**
 * The emulator settles every change in about half a second, so a page that shows a resource in
 * a transitional state (pending, stopping, DEPLOYING ...) polls at this interval until it ends.
 */
export const TRANSITION_POLL_INTERVAL_MS = 1000;

/** A refetchInterval that polls while any loaded item is in a transitional state. */
export function pollWhile<Data>(
  isTransitional: (data: Data) => boolean,
): (query: { state: { data: Data | undefined } }) => number | false {
  return (query) =>
    query.state.data !== undefined && isTransitional(query.state.data)
      ? TRANSITION_POLL_INTERVAL_MS
      : false;
}

function useCatalog<Data>(
  name: string,
  queryFn: () => Promise<Data>,
): UseQueryResult<Data, ApiError> {
  return useQuery<Data, ApiError>({
    queryKey: lightsailQueryKeys.catalog(name),
    queryFn,
    staleTime: Infinity,
  });
}

export const useRegion = (): UseQueryResult<RegionInfo, ApiError> =>
  useCatalog('region', lightsailApi.getRegion);
export const useBlueprints = (): UseQueryResult<BlueprintSummary[], ApiError> =>
  useCatalog('blueprints', lightsailApi.listBlueprints);
export const useBundles = (): UseQueryResult<InstanceBundle[], ApiError> =>
  useCatalog('bundles', lightsailApi.listBundles);
export const useDatabaseBlueprints = (): UseQueryResult<DatabaseBlueprint[], ApiError> =>
  useCatalog('database-blueprints', lightsailApi.listDatabaseBlueprints);
export const useDatabaseBundles = (): UseQueryResult<DatabaseBundle[], ApiError> =>
  useCatalog('database-bundles', lightsailApi.listDatabaseBundles);
export const useBucketBundles = (): UseQueryResult<BucketBundle[], ApiError> =>
  useCatalog('bucket-bundles', lightsailApi.listBucketBundles);
export const useContainerPowers = (): UseQueryResult<ContainerPower[], ApiError> =>
  useCatalog('container-powers', lightsailApi.listContainerPowers);
export const useDistributionPlans = (): UseQueryResult<DistributionPlan[], ApiError> =>
  useCatalog('distribution-bundles', lightsailApi.listDistributionPlans);

const TRANSITIONAL_INSTANCE_STATES = new Set(['pending', 'stopping', 'shutting-down']);
const TRANSITIONAL_DISK_STATES = new Set(['pending']);

/** True while an instance is between states, so pages poll until it settles. */
export function isInstanceTransitional(state: string): boolean {
  return TRANSITIONAL_INSTANCE_STATES.has(state);
}

export function useInstances(): UseQueryResult<InstanceSummary[], ApiError> {
  return useQuery<InstanceSummary[], ApiError>({
    queryKey: lightsailQueryKeys.instances,
    queryFn: lightsailApi.listInstances,
    refetchInterval: pollWhile((instances: InstanceSummary[]) =>
      instances.some((instance) => isInstanceTransitional(instance.state)),
    ),
  });
}

const TRANSITIONAL_CERTIFICATE_STATES = new Set(['PENDING_VALIDATION']);

/** The account's certificates; distributions attach them, the Certificates page lists them. */
export function useCertificates(): UseQueryResult<CertificateSummary[], ApiError> {
  return useQuery<CertificateSummary[], ApiError>({
    queryKey: lightsailQueryKeys.certificates,
    queryFn: lightsailApi.listCertificates,
    refetchInterval: pollWhile((certificates: CertificateSummary[]) =>
      certificates.some((certificate) => TRANSITIONAL_CERTIFICATE_STATES.has(certificate.status)),
    ),
  });
}

export function useDisks(): UseQueryResult<DiskSummary[], ApiError> {
  return useQuery<DiskSummary[], ApiError>({
    queryKey: lightsailQueryKeys.disks,
    queryFn: lightsailApi.listDisks,
    refetchInterval: pollWhile((disks: DiskSummary[]) =>
      disks.some((disk) => TRANSITIONAL_DISK_STATES.has(disk.state)),
    ),
  });
}

/**
 * A mutation that invalidates the given keys (with their children), plus the dashboard counts
 * when it creates or deletes something. Also after a failure, as a form that was refused because
 * of a change made elsewhere then shows that change. Every area builds its mutations on it.
 */
export function useLightsailMutation<Variables, Result = void>(
  mutationFn: (variables: Variables) => Promise<Result>,
  invalidates: readonly QueryKey[],
  { changesCount = false }: { changesCount?: boolean } = {},
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSettled: async () => {
      const keys = changesCount ? [...invalidates, queryKeys.services] : invalidates;
      await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}

export interface ReplaceTagsInput {
  resourceName: string;
  tags: LightsailTagInput[];
  /** The tags that the form was opened with. */
  loaded: LightsailTagInput[];
}

/** Saves a resource's tags; pass the keys of the queries that show them. */
export function useReplaceTags(
  invalidates: readonly QueryKey[],
): UseMutationResult<void, ApiError, ReplaceTagsInput> {
  return useLightsailMutation(
    ({ resourceName, tags, loaded }: ReplaceTagsInput) =>
      lightsailApi.replaceTags(resourceName, tags, loaded),
    invalidates,
  );
}

export interface AttachDiskInput {
  diskName: string;
  instanceName: string;
  diskPath: string;
}

export function useAttachDisk(): UseMutationResult<void, ApiError, AttachDiskInput> {
  return useLightsailMutation(
    ({ diskName, instanceName, diskPath }: AttachDiskInput) =>
      lightsailApi.attachDisk(diskName, instanceName, diskPath),
    [lightsailQueryKeys.disks, lightsailQueryKeys.instances],
  );
}

const DETACH_SETTLE_TIMEOUT_MS = 5000;

const delay = (milliseconds: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });

/**
 * DetachDisk answers at once, but the emulator keeps reporting the disk as attached for about
 * half a second (with no "detaching" state). Waiting until the disk list lets go means the
 * refetch after the mutation shows the disk detached on every page that lists it.
 */
export async function detachDiskAndWait(
  diskName: string,
  { timeoutMs = DETACH_SETTLE_TIMEOUT_MS, intervalMs = TRANSITION_POLL_INTERVAL_MS / 4 } = {},
): Promise<void> {
  await lightsailApi.detachDisk(diskName);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    // The detach itself succeeded; a failed read only ends the wait early
    const disks = await lightsailApi.listDisks().catch(() => null);
    const disk = disks?.find((candidate) => candidate.name === diskName);
    if (!disk?.isAttached) return;
    await delay(intervalMs);
  }
}

export function useDetachDisk(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(
    (diskName: string) => detachDiskAndWait(diskName),
    [lightsailQueryKeys.disks, lightsailQueryKeys.instances],
  );
}
