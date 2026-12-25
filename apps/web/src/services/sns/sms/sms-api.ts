import {
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';

export type SmsType = 'Promotional' | 'Transactional';

export interface SmsPreferences {
  isInSandbox: boolean;
  /** Null while the account never set it; SNS then sends as Promotional. */
  defaultMessageType: string | null;
  defaultSenderId: string | null;
  /** In US dollars. */
  monthlySpendLimit: string | null;
  deliveryStatusRoleArn: string | null;
  successSampleRate: string | null;
  usageReportBucket: string | null;
}

export interface UpdateSmsPreferencesInput {
  defaultMessageType: SmsType;
  /** Empty values clear the setting. */
  defaultSenderId: string;
  monthlySpendLimit: number;
  deliveryStatusRoleArn: string;
  successSampleRate: number;
  usageReportBucket: string;
}

const PREFERENCES_PATH = '/sns/sms-preferences';
const PREFERENCES_KEY = ['sns', 'sms-preferences'] as const;

export function useSmsPreferences(): UseQueryResult<SmsPreferences, ApiError> {
  return useQuery<SmsPreferences, ApiError>({
    queryKey: PREFERENCES_KEY,
    queryFn: async () =>
      (await request<{ smsPreferences: SmsPreferences }>(PREFERENCES_PATH)).smsPreferences,
  });
}

/** Takes only the preferences that changed: SNS keeps the others. */
export function useUpdateSmsPreferences(): UseMutationResult<
  void,
  ApiError,
  Partial<UpdateSmsPreferencesInput>
> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Partial<UpdateSmsPreferencesInput>>({
    mutationFn: (input) => request<void>(PREFERENCES_PATH, { method: 'PUT', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: PREFERENCES_KEY }),
  });
}
