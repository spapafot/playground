import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { wafApi } from './waf-api';
import type { WebAcl } from './waf-types';

export const wafKeys = {
  webAcls: ['waf', 'web-acls'] as const,
};

export function useWebAcls(): UseQueryResult<WebAcl[], ApiError> {
  return useQuery<WebAcl[], ApiError>({
    queryKey: wafKeys.webAcls,
    queryFn: wafApi.listWebAcls,
  });
}
