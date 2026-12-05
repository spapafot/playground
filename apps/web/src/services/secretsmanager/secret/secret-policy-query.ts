import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { secretsManagerApi } from '../secretsmanager-api';
import { secretsManagerKeys } from '../secretsmanager-queries';

/**
 * The secret's resource policy, read only while `enabled`. The emulator refuses
 * GetResourcePolicy on a secret that is scheduled for deletion, so the page turns the query off
 * for such a secret and while a deletion is being scheduled. It shares useSecretPolicy's key.
 */
export function useSecretPolicyWhile(
  name: string,
  enabled: boolean,
): UseQueryResult<string | null, ApiError> {
  return useQuery<string | null, ApiError>({
    queryKey: secretsManagerKeys.policy(name),
    queryFn: () => secretsManagerApi.getPolicy(name),
    enabled,
  });
}
