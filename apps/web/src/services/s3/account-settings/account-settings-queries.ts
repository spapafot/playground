import { useQuery } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import type { PublicAccessBlock } from '../s3-types';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';

const ACCOUNT_SETTINGS_KEY = ['s3', 'account-settings'] as const;

export interface AccountSettings {
  publicAccessBlock: PublicAccessBlock;
}

export function useAccountSettings() {
  return useQuery<AccountSettings, ApiError>({
    queryKey: ACCOUNT_SETTINGS_KEY,
    queryFn: async () =>
      (await request<{ settings: AccountSettings }>('/s3/account-settings')).settings,
  });
}

/** Changes the given settings and keeps the others. */
export function useChangeAccountPublicAccessBlock() {
  return useInvalidatingMutation(
    (changes: Partial<PublicAccessBlock>) =>
      request<void>('/s3/account-settings/public-access-block', { method: 'PUT', body: changes }),
    [ACCOUNT_SETTINGS_KEY],
  );
}
