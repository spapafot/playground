import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../api/client';
import type { Scope } from '../services/waf/waf-types';

/** A web ACL of AWS WAF, offered by the forms of what it can protect. */
export interface WebAclOption {
  arn: string;
  name: string;
  description: string | null;
}

/** "CLOUDFRONT" for a distribution, "REGIONAL" for everything else that has such a field. */
export function useWebAclOptions(
  scope: Scope,
  enabled = true,
): UseQueryResult<WebAclOption[], ApiError> {
  return useQuery<WebAclOption[], ApiError>({
    // Under the key of AWS WAF, so that a new web ACL refreshes the list
    queryKey: ['waf', 'web-acl-options', scope],
    queryFn: async () =>
      (await request<{ webAcls: WebAclOption[] }>(`/waf/web-acls/options?scope=${scope}`)).webAcls,
    enabled,
  });
}
