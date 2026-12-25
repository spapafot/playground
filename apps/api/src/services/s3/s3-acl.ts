import type { AccessControlPolicy, Grant, Grantee, Owner } from '@aws-sdk/client-s3';
import { z } from 'zod';

const ALL_USERS_URI = 'http://acs.amazonaws.com/groups/global/AllUsers';
const AUTHENTICATED_USERS_URI = 'http://acs.amazonaws.com/groups/global/AuthenticatedUsers';
const LOG_DELIVERY_URI = 'http://acs.amazonaws.com/groups/s3/LogDelivery';
const FULL_CONTROL = 'FULL_CONTROL';

const ACL_PERMISSIONS = ['READ', 'WRITE', 'READ_ACP', 'WRITE_ACP'] as const;
const GROUP_URIS = {
  everyone: ALL_USERS_URI,
  'authenticated-users': AUTHENTICATED_USERS_URI,
  'log-delivery': LOG_DELIVERY_URI,
} as const;

/** FULL_CONTROL stands for these on a bucket; WRITE does not exist on an object. */
export const BUCKET_ACL_PERMISSIONS: readonly AclPermission[] = ACL_PERMISSIONS;
export const OBJECT_ACL_PERMISSIONS: readonly AclPermission[] = ['READ', 'READ_ACP', 'WRITE_ACP'];

export type AclPermission = (typeof ACL_PERMISSIONS)[number];
type GroupGrantee = keyof typeof GROUP_URIS;
export type AclGranteeType = 'owner' | 'account' | GroupGrantee;

/** What one grantee may do. The console shows a row per grantee, S3 stores a grant per permission. */
export interface AclGrant {
  grantee: AclGranteeType;
  /** Canonical user ID of the owner or another account; null for the predefined groups. */
  canonicalId: string | null;
  permissions: AclPermission[];
}

export interface AccessControlList {
  ownerId: string | null;
  grants: AclGrant[];
}

const aclGrantSchema = z.object({
  grantee: z.enum(['owner', 'everyone', 'authenticated-users', 'log-delivery', 'account']),
  canonicalId: z.string().trim().min(1).nullable().default(null),
  permissions: z.array(z.enum(ACL_PERMISSIONS)),
});

export const aclGrantsSchema = z.array(
  aclGrantSchema.refine((grant) => grant.grantee !== 'account' || grant.canonicalId !== null, {
    message: 'A grant to another account needs its canonical user ID',
  }),
);

/** An access control list in the shape of the GET answer. */
export const loadedAclSchema = z.object({
  ownerId: z.string().nullable(),
  grants: z.array(aclGrantSchema),
});

function toGranteeType(grantee: Grantee, ownerId: string | null): AclGranteeType {
  const group = (Object.keys(GROUP_URIS) as GroupGrantee[]).find(
    (name) => GROUP_URIS[name] === grantee.URI,
  );
  if (group) return group;
  return grantee.ID === ownerId ? 'owner' : 'account';
}

export function toAccessControlList(
  owner: Owner | undefined,
  grants: Grant[] | undefined,
  allPermissions: readonly AclPermission[],
): AccessControlList {
  const ownerId = owner?.ID ?? null;
  const grantsByGrantee = new Map<string, AclGrant>();
  for (const { Grantee: grantee, Permission: permission } of grants ?? []) {
    if (!grantee || !permission) continue;
    const granteeType = toGranteeType(grantee, ownerId);
    const canonicalId = grantee.ID ?? null;
    const granteeKey = canonicalId ?? granteeType;
    const granted = permission === FULL_CONTROL ? allPermissions : [permission];
    const previous = grantsByGrantee.get(granteeKey)?.permissions ?? [];
    grantsByGrantee.set(granteeKey, {
      grantee: granteeType,
      canonicalId,
      permissions: ACL_PERMISSIONS.filter(
        (candidate) => previous.includes(candidate) || granted.includes(candidate),
      ),
    });
  }
  return { ownerId, grants: [...grantsByGrantee.values()] };
}

function toSdkGrantee(grant: AclGrant, owner: Owner): Grantee {
  if (grant.grantee === 'owner') return { Type: 'CanonicalUser', ID: owner.ID };
  if (grant.grantee === 'account') {
    return { Type: 'CanonicalUser', ID: grant.canonicalId ?? undefined };
  }
  return { Type: 'Group', URI: GROUP_URIS[grant.grantee] };
}

export function toAccessControlPolicy(
  owner: Owner,
  grants: AclGrant[],
  allPermissions: readonly AclPermission[],
): AccessControlPolicy {
  return {
    Owner: owner,
    Grants: grants.flatMap((grant) => {
      const hasEveryPermission = allPermissions.every((permission) =>
        grant.permissions.includes(permission),
      );
      const permissions = hasEveryPermission ? ([FULL_CONTROL] as const) : grant.permissions;
      return permissions.map((permission) => ({
        Grantee: toSdkGrantee(grant, owner),
        Permission: permission,
      }));
    }),
  };
}

/** A grant to Everyone or to any AWS account makes the bucket or object public. */
export function grantsPublicAccess(acl: AccessControlList): boolean {
  return acl.grants.some(
    (grant) =>
      (grant.grantee === 'everyone' || grant.grantee === 'authenticated-users') &&
      grant.permissions.length > 0,
  );
}
