import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { request } from '../../../api/client';
import { appApiPath } from '../amplify-api';
import { amplifyQueryKeys } from '../amplify-queries';

const overviewQueryKeys = {
  domainCount: (appId: string) => [...amplifyQueryKeys.app(appId), 'overview', 'domain-count'],
};

/**
 * How many custom domains the app has, for "Get to production". The Custom domains page owns the
 * domain data; a failed or unexpected answer counts as no domain, so the card still renders.
 */
async function countDomains(appId: string): Promise<number> {
  try {
    const body = await request<{ domains?: unknown }>(appApiPath(appId, '/domains'));
    return Array.isArray(body?.domains) ? body.domains.length : 0;
  } catch {
    return 0;
  }
}

export function useDomainCount(appId: string): UseQueryResult<number> {
  return useQuery<number>({
    queryKey: overviewQueryKeys.domainCount(appId),
    queryFn: () => countDomains(appId),
  });
}
