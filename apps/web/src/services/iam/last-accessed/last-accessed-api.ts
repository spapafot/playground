import { request } from '../../../api/client';

export interface GrantingPolicy {
  name: string;
  /** Null for an inline policy. */
  arn: string | null;
  type: 'MANAGED' | 'INLINE';
}

export interface ServiceAccess {
  serviceName: string;
  namespace: string;
  /** Null when the service was not accessed in the tracking period. */
  lastAuthenticated: string | null;
  lastAuthenticatedEntity: string | null;
  lastAuthenticatedRegion: string | null;
  /** For users, user groups and roles; empty for a policy. */
  grantingPolicies: GrantingPolicy[];
}

export interface LastAccessedReport {
  completedAt: string | null;
  services: ServiceAccess[];
}

export const lastAccessedApi = {
  /** Starts a service last accessed job in IAM and answers once it is complete. */
  getLastAccessed: async (arn: string): Promise<LastAccessedReport> =>
    (
      await request<{ lastAccessed: LastAccessedReport }>(
        `/iam/last-accessed?arn=${encodeURIComponent(arn)}`,
      )
    ).lastAccessed,
};
