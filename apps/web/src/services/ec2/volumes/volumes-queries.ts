import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import { ec2QueryKeys, invalidateEc2Areas, type Ec2QueryArea } from '../ec2-query-keys';
import { volumesApi } from './volumes-api';
import type {
  CopyVolumeInput,
  CreateVolumeInput,
  InstanceOption,
  ModifyVolumeInput,
  VolumeModificationSummary,
  VolumeSummary,
} from './volumes-types';

/** The emulator settles a change about 550 ms after the call, so poll about once a second. */
export const POLL_INTERVAL_MS = 1000;

const TRANSITIONAL_VOLUME_STATES = new Set(['creating', 'deleting']);
const TRANSITIONAL_ATTACHMENT_STATES = new Set(['attaching', 'detaching', 'busy']);
const ACTIVE_MODIFICATION_STATES = new Set(['modifying', 'optimizing']);

export const volumeQueryKeys = {
  list: [...ec2QueryKeys.area('volumes'), 'list'] as const,
  detail: (volumeId: string) => ec2QueryKeys.resource('volumes', volumeId),
  modifications: (volumeId: string) =>
    [...ec2QueryKeys.resource('volumes', volumeId), 'modifications'] as const,
  autoEnableIo: (volumeId: string) =>
    [...ec2QueryKeys.resource('volumes', volumeId), 'auto-enable-io'] as const,
  instanceOptions: (availabilityZone?: string) =>
    [...ec2QueryKeys.area('volumes'), 'instance-options', availabilityZone ?? 'all'] as const,
};

/** A volume whose state or attachment is still changing, so its list keeps polling. */
export function isVolumeTransitional(volume: VolumeSummary): boolean {
  return (
    TRANSITIONAL_VOLUME_STATES.has(volume.state ?? '') ||
    volume.attachments.some((attachment) =>
      TRANSITIONAL_ATTACHMENT_STATES.has(attachment.state ?? ''),
    )
  );
}

export function isModificationActive(modification: VolumeModificationSummary): boolean {
  return ACTIVE_MODIFICATION_STATES.has(modification.state ?? '');
}

/**
 * Refreshes an area and the dashboard counts after a delete, but not the deleted resource's own
 * queries: its page may still be open, and a refetch would answer 404 before it navigates away.
 */
export async function invalidateAfterDelete(
  queryClient: QueryClient,
  area: Ec2QueryArea,
  resourceId: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: ec2QueryKeys.area(area),
      predicate: (query) => query.queryKey[2] !== resourceId,
    }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

export function useVolumes(): UseQueryResult<VolumeSummary[], ApiError> {
  return useQuery<VolumeSummary[], ApiError>({
    queryKey: volumeQueryKeys.list,
    queryFn: volumesApi.listVolumes,
    refetchInterval: (query) =>
      query.state.data?.some(isVolumeTransitional) ? POLL_INTERVAL_MS : false,
  });
}

export function useVolume(volumeId: string): UseQueryResult<VolumeSummary, ApiError> {
  return useQuery<VolumeSummary, ApiError>({
    queryKey: volumeQueryKeys.detail(volumeId),
    queryFn: () => volumesApi.getVolume(volumeId),
    refetchInterval: (query) =>
      query.state.data && isVolumeTransitional(query.state.data) ? POLL_INTERVAL_MS : false,
  });
}

export function useVolumeModifications(
  volumeId: string,
): UseQueryResult<VolumeModificationSummary[], ApiError> {
  return useQuery<VolumeModificationSummary[], ApiError>({
    queryKey: volumeQueryKeys.modifications(volumeId),
    queryFn: () => volumesApi.listModifications(volumeId),
    refetchInterval: (query) =>
      query.state.data?.some(isModificationActive) ? POLL_INTERVAL_MS : false,
  });
}

/** Running and stopped instances (and the ones changing state), all or of one zone. */
export function useInstanceOptions(
  availabilityZone?: string,
  options: { enabled?: boolean } = {},
): UseQueryResult<InstanceOption[], ApiError> {
  return useQuery<InstanceOption[], ApiError>({
    queryKey: volumeQueryKeys.instanceOptions(availabilityZone),
    queryFn: () => volumesApi.listInstanceOptions(availabilityZone),
    enabled: options.enabled ?? true,
  });
}

export function useCreateVolume(): UseMutationResult<VolumeSummary, ApiError, CreateVolumeInput> {
  const queryClient = useQueryClient();
  return useMutation<VolumeSummary, ApiError, CreateVolumeInput>({
    mutationFn: volumesApi.createVolume,
    onSuccess: () => invalidateEc2Areas(queryClient, ['volumes']),
  });
}

export function useCopyVolume(
  volumeId: string,
): UseMutationResult<VolumeSummary, ApiError, CopyVolumeInput> {
  const queryClient = useQueryClient();
  return useMutation<VolumeSummary, ApiError, CopyVolumeInput>({
    mutationFn: (input) => volumesApi.copyVolume(volumeId, input),
    onSuccess: () => invalidateEc2Areas(queryClient, ['volumes']),
  });
}

export function useAutoEnableIo(volumeId: string): UseQueryResult<boolean, ApiError> {
  return useQuery<boolean, ApiError>({
    queryKey: volumeQueryKeys.autoEnableIo(volumeId),
    queryFn: () => volumesApi.getAutoEnableIo(volumeId),
  });
}

export function useSetAutoEnableIo(volumeId: string): UseMutationResult<void, ApiError, boolean> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, boolean>({
    mutationFn: (enabled) => volumesApi.setAutoEnableIo(volumeId, enabled),
    onSuccess: () => invalidateEc2Areas(queryClient, ['volumes']),
  });
}

export function useModifyVolume(
  volumeId: string,
): UseMutationResult<unknown, ApiError, ModifyVolumeInput> {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, ModifyVolumeInput>({
    mutationFn: (input) => volumesApi.modifyVolume(volumeId, input),
    onSuccess: () => invalidateEc2Areas(queryClient, ['volumes']),
  });
}

export function useDeleteVolume(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: volumesApi.deleteVolume,
    onSuccess: (_result, volumeId) => invalidateAfterDelete(queryClient, 'volumes', volumeId),
  });
}

export interface AttachVolumeVariables {
  volumeId: string;
  instanceId: string;
  device: string;
}

/** Attaching changes the instance's block devices too, so its area refreshes as well. */
export function useAttachVolume(): UseMutationResult<void, ApiError, AttachVolumeVariables> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, AttachVolumeVariables>({
    mutationFn: ({ volumeId, instanceId, device }) =>
      volumesApi.attachVolume(volumeId, instanceId, device),
    onSuccess: () => invalidateEc2Areas(queryClient, ['volumes', 'instances']),
  });
}

export function useDetachVolume(): UseMutationResult<
  void,
  ApiError,
  { volumeId: string; force: boolean }
> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { volumeId: string; force: boolean }>({
    mutationFn: ({ volumeId, force }) => volumesApi.detachVolume(volumeId, { force }),
    onSuccess: () => invalidateEc2Areas(queryClient, ['volumes', 'instances']),
  });
}
