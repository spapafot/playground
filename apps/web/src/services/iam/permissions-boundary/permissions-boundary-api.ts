import { request } from '../../../api/client';
import type { PolicyEntity } from '../iam-types';

/** Only roles and users can have a permissions boundary; groups cannot. */
export type BoundedPrincipalKind = 'role' | 'user';

const COLLECTIONS: Record<BoundedPrincipalKind, string> = { role: 'roles', user: 'users' };

function boundaryApiPath(kind: BoundedPrincipalKind, name: string): string {
  return `/iam/${COLLECTIONS[kind]}/${encodeURIComponent(name)}/permissions-boundary`;
}

export const permissionsBoundaryApi = {
  set: (kind: BoundedPrincipalKind, name: string, policyArn: string): Promise<void> =>
    request<void>(boundaryApiPath(kind, name), { method: 'PUT', body: { policyArn } }),
  remove: (kind: BoundedPrincipalKind, name: string): Promise<void> =>
    request<void>(boundaryApiPath(kind, name), { method: 'DELETE' }),
  /** The roles and users the policy bounds. */
  listBoundedEntities: async (policyArn: string): Promise<PolicyEntity[]> =>
    (
      await request<{ entities: PolicyEntity[] }>(
        `/iam/policies/${encodeURIComponent(policyArn)}/entities?usage=PermissionsBoundary`,
      )
    ).entities,
};
