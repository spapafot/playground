import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { cloudFrontApi } from './cloudfront-api';
import type { Distribution } from './cloudfront-types';

export const cloudFrontKeys = {
  distributions: ['cloudfront', 'distributions'] as const,
};

export function useDistributions(): UseQueryResult<Distribution[], ApiError> {
  return useQuery<Distribution[], ApiError>({
    queryKey: cloudFrontKeys.distributions,
    queryFn: cloudFrontApi.listDistributions,
  });
}
