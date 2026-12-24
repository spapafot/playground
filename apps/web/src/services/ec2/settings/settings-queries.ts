import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas } from '../ec2-query-keys';
import { settingsApi } from './settings-api';
import type {
  AllowedImagesSettings,
  CreditSpecificationSummary,
  DataProtectionSettings,
  ResourceVisibility,
  ZoneSummary,
} from './settings-types';

export const settingsQueryKeys = {
  dataProtection: [...ec2QueryKeys.area('settings'), 'data-protection'] as const,
  allowedImages: [...ec2QueryKeys.area('settings'), 'allowed-images'] as const,
  managedResources: [...ec2QueryKeys.area('settings'), 'managed-resources'] as const,
  serialConsole: [...ec2QueryKeys.area('settings'), 'serial-console'] as const,
  zones: [...ec2QueryKeys.area('settings'), 'zones'] as const,
  creditSpecifications: [...ec2QueryKeys.area('settings'), 'credit-specifications'] as const,
};

/** EBS encryption by default, block public access and IMDS defaults. */
export function useDataProtectionSettings(): UseQueryResult<DataProtectionSettings, ApiError> {
  return useQuery<DataProtectionSettings, ApiError>({
    queryKey: settingsQueryKeys.dataProtection,
    queryFn: settingsApi.getDataProtection,
  });
}

export function useAllowedImages(): UseQueryResult<AllowedImagesSettings, ApiError> {
  return useQuery<AllowedImagesSettings, ApiError>({
    queryKey: settingsQueryKeys.allowedImages,
    queryFn: settingsApi.getAllowedImages,
  });
}

export function useManagedResourceVisibility(): UseQueryResult<ResourceVisibility, ApiError> {
  return useQuery<ResourceVisibility, ApiError>({
    queryKey: settingsQueryKeys.managedResources,
    queryFn: settingsApi.getManagedResourceVisibility,
  });
}

export function useSerialConsoleAccess(): UseQueryResult<boolean, ApiError> {
  return useQuery<boolean, ApiError>({
    queryKey: settingsQueryKeys.serialConsole,
    queryFn: settingsApi.getSerialConsoleAccess,
  });
}

export function useZones(): UseQueryResult<ZoneSummary[], ApiError> {
  return useQuery<ZoneSummary[], ApiError>({
    queryKey: settingsQueryKeys.zones,
    queryFn: settingsApi.listZones,
  });
}

export function useCreditSpecifications(): UseQueryResult<CreditSpecificationSummary[], ApiError> {
  return useQuery<CreditSpecificationSummary[], ApiError>({
    queryKey: settingsQueryKeys.creditSpecifications,
    queryFn: settingsApi.listCreditSpecifications,
  });
}

/**
 * A settings change of any kind; every settings query refreshes afterwards, so a Manage dialog
 * only passes the call to make.
 */
export function useUpdateSetting<Variables>(
  update: (variables: Variables) => Promise<void>,
): UseMutationResult<void, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Variables>({
    mutationFn: update,
    // Also after a failure: the settings may have changed elsewhere, or only in part
    onSettled: () => invalidateEc2Areas(queryClient, ['settings']),
  });
}
