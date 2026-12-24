import { request } from '../../../api/client';
import { bucketApiPath } from '../s3-api';
import type { AccessControlList, AclGrant, ObjectOwnership, PublicAccessBlock } from '../s3-types';

export const permissionsApi = {
  /** Changes the given settings and keeps the others. */
  changePublicAccessBlock: (
    bucketName: string,
    changes: Partial<PublicAccessBlock>,
  ): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/public-access-block`, {
      method: 'PUT',
      body: changes,
    }),

  /** Loaded is the policy as the page last read it, null for none. */
  putPolicy: (bucketName: string, policy: string, loaded: string | null): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/policy`, {
      method: 'PUT',
      body: { policy, loaded },
    }),

  deletePolicy: (bucketName: string): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/policy`, { method: 'DELETE' }),

  putOwnership: (bucketName: string, ownership: ObjectOwnership): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/ownership`, { method: 'PUT', body: { ownership } }),

  putAcl: (bucketName: string, grants: AclGrant[], loaded: AccessControlList): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/acl`, {
      method: 'PUT',
      body: { grants, loaded },
    }),

  /** Replaces the rules; an empty list removes the configuration. */
  putCors: (bucketName: string, rules: unknown[], loaded: string | null): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/cors`, {
      method: 'PUT',
      body: { rules, loaded },
    }),
};
