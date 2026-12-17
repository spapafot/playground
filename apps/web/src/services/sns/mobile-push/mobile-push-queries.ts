import {
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { CreatedResource } from '../sns-types';
import { mobilePushApi } from './mobile-push-api';
import type {
  CreatePlatformApplicationInput,
  EndpointInput,
  PlatformApplication,
  PlatformEndpoint,
  UpdateEndpointInput,
  UpdatePlatformApplicationInput,
} from './mobile-push-types';

const mobilePushKeys = {
  applications: ['sns', 'platform-applications'] as const,
  application: (arn: string) => ['sns', 'platform-applications', arn] as const,
  endpoints: (arn: string) => ['sns', 'platform-applications', arn, 'endpoints'] as const,
};

export function usePlatformApplications(): UseQueryResult<PlatformApplication[], ApiError> {
  return useQuery<PlatformApplication[], ApiError>({
    queryKey: mobilePushKeys.applications,
    queryFn: mobilePushApi.listApplications,
  });
}

export function usePlatformApplication(
  applicationArn: string,
): UseQueryResult<PlatformApplication, ApiError> {
  return useQuery<PlatformApplication, ApiError>({
    queryKey: mobilePushKeys.application(applicationArn),
    queryFn: () => mobilePushApi.getApplication(applicationArn),
  });
}

export function usePlatformEndpoints(
  applicationArn: string,
): UseQueryResult<PlatformEndpoint[], ApiError> {
  return useQuery<PlatformEndpoint[], ApiError>({
    queryKey: mobilePushKeys.endpoints(applicationArn),
    queryFn: () => mobilePushApi.listEndpoints(applicationArn),
  });
}

export function useCreatePlatformApplication(): UseMutationResult<
  CreatedResource,
  ApiError,
  CreatePlatformApplicationInput
> {
  const queryClient = useQueryClient();
  return useMutation<CreatedResource, ApiError, CreatePlatformApplicationInput>({
    mutationFn: mobilePushApi.createApplication,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: mobilePushKeys.applications }),
  });
}

export function useUpdatePlatformApplication(
  applicationArn: string,
): UseMutationResult<void, ApiError, UpdatePlatformApplicationInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, UpdatePlatformApplicationInput>({
    mutationFn: (input) => mobilePushApi.updateApplication(applicationArn, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: mobilePushKeys.applications }),
  });
}

export function useDeletePlatformApplication(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: mobilePushApi.deleteApplication,
    // Only the list: the open details page of the deleted application would turn into a 404
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: mobilePushKeys.applications, exact: true }),
  });
}

export function useCreatePlatformEndpoint(
  applicationArn: string,
): UseMutationResult<CreatedResource, ApiError, EndpointInput> {
  const queryClient = useQueryClient();
  return useMutation<CreatedResource, ApiError, EndpointInput>({
    mutationFn: (input) => mobilePushApi.createEndpoint(applicationArn, input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: mobilePushKeys.endpoints(applicationArn) }),
  });
}

export function useUpdatePlatformEndpoint(
  applicationArn: string,
  endpointArn: string,
): UseMutationResult<void, ApiError, UpdateEndpointInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, UpdateEndpointInput>({
    mutationFn: (input) => mobilePushApi.updateEndpoint(endpointArn, input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: mobilePushKeys.endpoints(applicationArn) }),
  });
}

export function useDeletePlatformEndpoint(
  applicationArn: string,
): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: mobilePushApi.deleteEndpoint,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: mobilePushKeys.endpoints(applicationArn) }),
  });
}
