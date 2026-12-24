import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas, type Ec2QueryArea } from '../ec2-query-keys';
import { invalidateAfterDelete } from '../security-groups/invalidate-after-delete';
import { launchTemplatesApi } from './launch-templates-api';
import type {
  CreateLaunchTemplateInput,
  CreateLaunchTemplateVersionInput,
  LaunchTemplateData,
  LaunchTemplateDetail,
  LaunchTemplateSummary,
  LaunchTemplateVersionSummary,
} from './launch-templates-types';

/** Every launch template query sits under ['ec2', 'launch-templates']. */
export const launchTemplateQueryKeys = {
  list: [...ec2QueryKeys.area('launch-templates'), 'list'] as const,
  detail: (launchTemplateId: string) => ec2QueryKeys.resource('launch-templates', launchTemplateId),
  instanceData: (instanceId: string) =>
    [...ec2QueryKeys.area('launch-templates'), 'instance-data', instanceId] as const,
};

const TEMPLATE_AREAS: readonly Ec2QueryArea[] = ['launch-templates'];
/** A form's "Create security group" adds a group, so the pickers refresh too. */
const TEMPLATE_AND_GROUP_AREAS: readonly Ec2QueryArea[] = ['launch-templates', 'security-groups'];

export function useLaunchTemplates(): UseQueryResult<LaunchTemplateSummary[], ApiError> {
  return useQuery<LaunchTemplateSummary[], ApiError>({
    queryKey: launchTemplateQueryKeys.list,
    queryFn: launchTemplatesApi.listLaunchTemplates,
  });
}

/** The template with all its versions; pass an empty ID to skip the request. */
export function useLaunchTemplate(
  launchTemplateId: string,
): UseQueryResult<LaunchTemplateDetail, ApiError> {
  return useQuery<LaunchTemplateDetail, ApiError>({
    queryKey: launchTemplateQueryKeys.detail(launchTemplateId),
    queryFn: () => launchTemplatesApi.getLaunchTemplate(launchTemplateId),
    enabled: launchTemplateId !== '',
  });
}

/** The settings of an instance for a new template; pass an empty ID to skip the request. */
export function useInstanceTemplateData(
  instanceId: string,
): UseQueryResult<LaunchTemplateData, ApiError> {
  return useQuery<LaunchTemplateData, ApiError>({
    queryKey: launchTemplateQueryKeys.instanceData(instanceId),
    queryFn: () => launchTemplatesApi.getInstanceData(instanceId),
    // The form fills itself once, so it must not start from the settings of an earlier visit
    gcTime: 0,
    enabled: instanceId !== '',
  });
}

export function useCreateLaunchTemplate(): UseMutationResult<
  LaunchTemplateSummary,
  ApiError,
  CreateLaunchTemplateInput
> {
  const queryClient = useQueryClient();
  return useMutation<LaunchTemplateSummary, ApiError, CreateLaunchTemplateInput>({
    mutationFn: launchTemplatesApi.createLaunchTemplate,
    onSuccess: (_template, input) =>
      invalidateEc2Areas(
        queryClient,
        input.createSecurityGroup ? TEMPLATE_AND_GROUP_AREAS : TEMPLATE_AREAS,
      ),
  });
}

export interface CreateVersionVariables {
  launchTemplateId: string;
  input: CreateLaunchTemplateVersionInput;
}

export function useCreateLaunchTemplateVersion(): UseMutationResult<
  LaunchTemplateVersionSummary,
  ApiError,
  CreateVersionVariables
> {
  const queryClient = useQueryClient();
  return useMutation<LaunchTemplateVersionSummary, ApiError, CreateVersionVariables>({
    mutationFn: ({ launchTemplateId, input }) =>
      launchTemplatesApi.createLaunchTemplateVersion(launchTemplateId, input),
    onSuccess: (_version, { input }) =>
      invalidateEc2Areas(
        queryClient,
        input.createSecurityGroup ? TEMPLATE_AND_GROUP_AREAS : TEMPLATE_AREAS,
      ),
  });
}

export interface TemplateVersionVariables {
  launchTemplateId: string;
  versionNumber: number;
}

export function useSetDefaultLaunchTemplateVersion(): UseMutationResult<
  void,
  ApiError,
  TemplateVersionVariables
> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TemplateVersionVariables>({
    mutationFn: ({ launchTemplateId, versionNumber }) =>
      launchTemplatesApi.setDefaultVersion(launchTemplateId, versionNumber),
    onSuccess: () => invalidateEc2Areas(queryClient, TEMPLATE_AREAS),
  });
}

export function useDeleteLaunchTemplateVersion(): UseMutationResult<
  void,
  ApiError,
  TemplateVersionVariables
> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TemplateVersionVariables>({
    mutationFn: ({ launchTemplateId, versionNumber }) =>
      launchTemplatesApi.deleteLaunchTemplateVersion(launchTemplateId, versionNumber),
    onSuccess: () => invalidateEc2Areas(queryClient, TEMPLATE_AREAS),
  });
}

export function useDeleteLaunchTemplate(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: launchTemplatesApi.deleteLaunchTemplate,
    // The detail page and the split panel would refetch the deleted template and answer 404
    onSuccess: (_result, launchTemplateId) =>
      invalidateAfterDelete(queryClient, 'launch-templates', [launchTemplateId]),
  });
}
