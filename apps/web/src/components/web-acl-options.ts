import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../api/client';

/** A regional web ACL of AWS WAF, offered by the forms of what it can protect. */
export interface WebAclOption {
  arn: string;
  name: string;
  description: string | null;
}

/** Under the key of AWS WAF, so that a new web ACL refreshes the list. */
const WEB_ACL_OPTIONS_KEY = ['waf', 'web-acl-options'] as const;

async function listWebAclOptions(): Promise<WebAclOption[]> {
  const { webAcls } = await request<{ webAcls: WebAclOption[] }>('/ec2/load-balancers/web-acls');
  return webAcls;
}

export function useWebAclOptions(enabled = true): UseQueryResult<WebAclOption[], ApiError> {
  return useQuery<WebAclOption[], ApiError>({
    queryKey: WEB_ACL_OPTIONS_KEY,
    queryFn: listWebAclOptions,
    enabled,
  });
}
