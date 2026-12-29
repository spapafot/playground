import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { wafKeys } from '../waf-queries';
import type { WafKey, WafResource } from '../waf-types';
import type { SetKind, StoredSet } from './set-kinds';

export function useSets(kind: SetKind): UseQueryResult<WafResource[], ApiError> {
  return useQuery<WafResource[], ApiError>({
    queryKey: wafKeys.list(kind.collection),
    queryFn: kind.list,
  });
}

export function useSet(kind: SetKind, key: WafKey): UseQueryResult<StoredSet, ApiError> {
  return useQuery<StoredSet, ApiError>({
    queryKey: wafKeys.detail(kind.collection, key),
    queryFn: () => kind.read(key),
  });
}
