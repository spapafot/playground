import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { invalidateEc2Areas, type Ec2QueryArea } from '../ec2-query-keys';
import type { LaunchTemplateData } from '../launch-templates/launch-templates-types';
import { launchApi } from './launch-api';
import type { LaunchInput, LaunchPreview, LaunchResult } from './launch-types';

/** A launch adds instances, their root volumes and interfaces, and maybe a security group. */
const LAUNCH_AREAS: readonly Ec2QueryArea[] = [
  'instances',
  'volumes',
  'network-interfaces',
  'security-groups',
];

export function useInstanceLaunchData(
  instanceId: string,
): UseQueryResult<LaunchTemplateData, ApiError> {
  return useQuery<LaunchTemplateData, ApiError>({
    queryKey: ['ec2', 'instances', 'launch-data', instanceId],
    queryFn: () => launchApi.getInstanceData(instanceId),
    // The form fills itself once, so it must not start from the settings of an earlier visit
    gcTime: 0,
  });
}

export function useLaunchInstances(): UseMutationResult<LaunchResult, ApiError, LaunchInput> {
  const queryClient = useQueryClient();
  return useMutation<LaunchResult, ApiError, LaunchInput>({
    mutationFn: launchApi.launchInstances,
    onSuccess: () => invalidateEc2Areas(queryClient, LAUNCH_AREAS),
  });
}

/** "Preview code": the requests the launch would send. Reads only. */
export function usePreviewLaunch(): UseMutationResult<LaunchPreview, ApiError, LaunchInput> {
  return useMutation<LaunchPreview, ApiError, LaunchInput>({ mutationFn: launchApi.previewLaunch });
}
