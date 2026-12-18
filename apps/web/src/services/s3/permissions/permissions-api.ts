import { request } from '../../../api/client';
import { bucketApiPath } from '../s3-api';
import type { AclGrant, ObjectOwnership, PublicAccessBlock } from '../s3-types';

export const permissionsApi = {
  putPublicAccessBlock: (bucketName: string, settings: PublicAccessBlock): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/public-access-block`, {
      method: 'PUT',
      body: settings,
    }),

  putPolicy: (bucketName: string, policy: string): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/policy`, { method: 'PUT', body: { policy } }),

  deletePolicy: (bucketName: string): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/policy`, { method: 'DELETE' }),

  putOwnership: (bucketName: string, ownership: ObjectOwnership): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/ownership`, { method: 'PUT', body: { ownership } }),

  putAcl: (bucketName: string, grants: AclGrant[]): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/acl`, { method: 'PUT', body: { grants } }),

  /** Replaces the rules; an empty list removes the configuration. */
  putCors: (bucketName: string, rules: unknown[]): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/cors`, { method: 'PUT', body: { rules } }),
};
