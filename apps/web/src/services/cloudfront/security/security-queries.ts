import { useQuery, type QueryKey, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { cloudFrontKeys, DISTRIBUTION_CHANGE_KEYS } from '../cloudfront-queries';
import type {
  Edit,
  GeoRestriction,
  Protections,
  WebAclChoice,
  WebAclOption,
} from '../cloudfront-types';

const WEB_ACLS_KEY = ['cloudfront', 'web-acls'] as const;

/** A save can make a web ACL, and AWS WAF shows which resources each one protects. */
export const WEB_ACL_CHANGE_KEYS: readonly QueryKey[] = [
  ...DISTRIBUTION_CHANGE_KEYS,
  WEB_ACLS_KEY,
  ['waf'],
];

const distributionPath = (id: string) => `/cloudfront/distributions/${encodeURIComponent(id)}`;

/** `loaded` is the web ACL that the form was opened with. */
export function updateWebAcl(
  id: string,
  change: { choice: WebAclChoice; loaded: string | null },
): Promise<void> {
  return request<void>(`${distributionPath(id)}/web-acl`, { method: 'PUT', body: change });
}

export function updateGeoRestriction(id: string, edit: Edit<GeoRestriction>): Promise<void> {
  return request<void>(`${distributionPath(id)}/geo-restriction`, { method: 'PUT', body: edit });
}

export function useProtections(id: string): UseQueryResult<Protections, ApiError> {
  return useQuery<Protections, ApiError>({
    queryKey: [...cloudFrontKeys.distribution(id), 'protections'],
    queryFn: async () =>
      (await request<{ protections: Protections }>(`${distributionPath(id)}/protections`))
        .protections,
  });
}

export function useWebAclOptions(isEnabled: boolean): UseQueryResult<WebAclOption[], ApiError> {
  return useQuery<WebAclOption[], ApiError>({
    queryKey: WEB_ACLS_KEY,
    queryFn: async () =>
      (await request<{ webAcls: WebAclOption[] }>('/cloudfront/web-acls')).webAcls,
    enabled: isEnabled,
  });
}
