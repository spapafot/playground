import { request } from '../../../api/client';
import type { EncryptionSettings } from '../encryption/encryption-draft';
import type { ObjectMetadata } from '../metadata/metadata-draft';
import { bucketApiPath, objectApiPath } from '../s3-api';
import { toObjectRef } from '../s3-format';
import type {
  AccessControlList,
  AclGrant,
  ActionFailure,
  ObjectRef,
  ObjectRetention,
  ObjectRow,
  TagMap,
} from '../s3-types';

/** Objects by key, folders by prefix, which stands for everything under them. */
export interface ActionTargets {
  objects: ObjectRef[];
  prefixes: string[];
}

export interface ActionResult {
  succeededCount: number;
  failed: ActionFailure[];
}

/** Whether new tags or metadata come on top of the existing ones or instead of them. */
export type EditMode = 'add' | 'replace';

export interface CopyInput {
  targets: ActionTargets;
  /** The folder the objects were chosen in. */
  basePrefix: string;
  destinationBucket: string;
  destinationPrefix: string;
  copiesSettings: boolean;
}

export type RetrievalTier = 'Standard' | 'Bulk' | 'Expedited';

export interface PresignedUrl {
  url: string;
  expiresAt: string;
}

export interface TotalSize {
  objectCount: number;
  totalSize: number;
}

export function toActionTargets(rows: ObjectRow[]): ActionTargets {
  return {
    objects: rows.flatMap((row) => (row.kind === 'file' ? [toObjectRef(row)] : [])),
    prefixes: rows.flatMap((row) => (row.kind === 'folder' ? [row.key] : [])),
  };
}

function runAction<Result = ActionResult>(
  bucketName: string,
  action: string,
  body: object,
): Promise<Result> {
  return request<Result>(`${bucketApiPath(bucketName)}/object-actions/${action}`, {
    method: 'POST',
    body,
  });
}

export const objectActionsApi = {
  copy: (bucketName: string, input: CopyInput) => runAction(bucketName, 'copy', input),

  move: (bucketName: string, input: CopyInput) => runAction(bucketName, 'move', input),

  rename: (bucketName: string, key: string, newName: string) =>
    runAction<{ key: string }>(bucketName, 'rename', { key, newName }),

  setStorageClass: (bucketName: string, targets: ActionTargets, storageClass: string) =>
    runAction(bucketName, 'storage-class', { targets, storageClass }),

  /** Null takes the bucket's default encryption. */
  setEncryption: (
    bucketName: string,
    targets: ActionTargets,
    encryption: EncryptionSettings | null,
  ) => runAction(bucketName, 'encryption', { targets, encryption }),

  editMetadata: (
    bucketName: string,
    targets: ActionTargets,
    change: { mode: EditMode; metadata: ObjectMetadata; loaded?: ObjectMetadata },
  ) => runAction(bucketName, 'metadata', { targets, ...change }),

  editTags: (
    bucketName: string,
    targets: ActionTargets,
    change: { mode: EditMode; tags: TagMap; loaded?: TagMap },
  ) => runAction(bucketName, 'tags', { targets, ...change }),

  makePublic: (bucketName: string, targets: ActionTargets) =>
    runAction(bucketName, 'make-public', { targets }),

  restore: (bucketName: string, targets: ActionTargets, days: number, tier: RetrievalTier) =>
    runAction(bucketName, 'restore', { targets, days, tier }),

  getTotalSize: (bucketName: string, targets: ActionTargets) =>
    runAction<TotalSize>(bucketName, 'total-size', { targets }),

  createPresignedUrl: (bucketName: string, object: ObjectRef, expiresInSeconds: number) =>
    request<PresignedUrl>(objectApiPath(bucketName, object, '/presigned-url'), {
      method: 'POST',
      body: { expiresInSeconds },
    }),

  getAcl: async (bucketName: string, object: ObjectRef): Promise<AccessControlList> => {
    const path = objectApiPath(bucketName, object, '/acl');
    return (await request<{ acl: AccessControlList }>(path)).acl;
  },

  putAcl: (bucketName: string, object: ObjectRef, grants: AclGrant[], loaded: AccessControlList) =>
    request<void>(objectApiPath(bucketName, object, '/acl'), {
      method: 'PUT',
      body: { grants, loaded },
    }),

  putLegalHold: (bucketName: string, object: ObjectRef, enabled: boolean) =>
    request<void>(objectApiPath(bucketName, object, '/legal-hold'), {
      method: 'PUT',
      body: { enabled },
    }),

  putRetention: (
    bucketName: string,
    object: ObjectRef,
    input: {
      retention: ObjectRetention | null;
      bypassGovernance: boolean;
      loaded: ObjectRetention | null;
    },
  ) =>
    request<void>(objectApiPath(bucketName, object, '/retention'), { method: 'PUT', body: input }),
};
