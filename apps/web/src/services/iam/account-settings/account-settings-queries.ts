import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useIamMutation } from '../iam-queries';
import {
  accountSettingsApi,
  type PasswordPolicy,
  type PasswordPolicyEdit,
  type StsSettings,
} from './account-settings-api';

export const accountSettingsQueryKeys = {
  alias: ['iam', 'account-alias'] as const,
  passwordPolicy: ['iam', 'password-policy'] as const,
  stsSettings: ['iam', 'sts-settings'] as const,
};

export function useAccountAlias(): UseQueryResult<string | null, ApiError> {
  return useQuery<string | null, ApiError>({
    queryKey: accountSettingsQueryKeys.alias,
    queryFn: accountSettingsApi.getAccountAlias,
  });
}

export function useSetAccountAlias() {
  return useIamMutation<void, string>(accountSettingsApi.setAccountAlias);
}

export function useDeleteAccountAlias() {
  return useIamMutation<void, void>(accountSettingsApi.deleteAccountAlias);
}

export function usePasswordPolicy(): UseQueryResult<PasswordPolicy | null, ApiError> {
  return useQuery<PasswordPolicy | null, ApiError>({
    queryKey: accountSettingsQueryKeys.passwordPolicy,
    queryFn: accountSettingsApi.getPasswordPolicy,
  });
}

/** Null goes back to the IAM default password policy. */
export function useSavePasswordPolicy() {
  return useIamMutation<void, PasswordPolicyEdit | null>((edit) =>
    edit === null
      ? accountSettingsApi.deletePasswordPolicy()
      : accountSettingsApi.updatePasswordPolicy(edit),
  );
}

export function useStsSettings(): UseQueryResult<StsSettings, ApiError> {
  return useQuery<StsSettings, ApiError>({
    queryKey: accountSettingsQueryKeys.stsSettings,
    queryFn: accountSettingsApi.getStsSettings,
  });
}

export function useSetStsSettings() {
  return useIamMutation<void, StsSettings>(accountSettingsApi.setStsSettings);
}
