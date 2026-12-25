import type { AclGrant, AclGranteeType, AclPermission } from '../s3-types';

export type AclResourceType = 'bucket' | 'object';

export interface AclPermissionOption {
  permission: AclPermission;
  label: string;
}

export interface AclColumn {
  id: string;
  header: string;
  options: AclPermissionOption[];
}

export interface PredefinedGrantee {
  grantee: AclGranteeType;
  name: string;
  /** Group URI, or null for the owner, who is shown with a canonical ID. */
  groupUri: string | null;
}

/** The permission columns of the console's ACL tables. An object has no write permission. */
export const ACL_COLUMNS: Record<AclResourceType, AclColumn[]> = {
  bucket: [
    {
      id: 'objects',
      header: 'Objects',
      options: [
        { permission: 'READ', label: 'List' },
        { permission: 'WRITE', label: 'Write' },
      ],
    },
    {
      id: 'acl',
      header: 'Bucket ACL',
      options: [
        { permission: 'READ_ACP', label: 'Read' },
        { permission: 'WRITE_ACP', label: 'Write' },
      ],
    },
  ],
  object: [
    { id: 'objects', header: 'Object', options: [{ permission: 'READ', label: 'Read' }] },
    {
      id: 'acl',
      header: 'Object ACL',
      options: [
        { permission: 'READ_ACP', label: 'Read' },
        { permission: 'WRITE_ACP', label: 'Write' },
      ],
    },
  ],
};

const EVERYONE: PredefinedGrantee = {
  grantee: 'everyone',
  name: 'Everyone (public access)',
  groupUri: 'http://acs.amazonaws.com/groups/global/AllUsers',
};
const AUTHENTICATED_USERS: PredefinedGrantee = {
  grantee: 'authenticated-users',
  name: 'Authenticated users group (anyone with an AWS account)',
  groupUri: 'http://acs.amazonaws.com/groups/global/AuthenticatedUsers',
};

/** The grantees the console always lists, whether or not they have permissions. */
export const PREDEFINED_GRANTEES: Record<AclResourceType, PredefinedGrantee[]> = {
  bucket: [
    { grantee: 'owner', name: 'Bucket owner (your AWS account)', groupUri: null },
    EVERYONE,
    AUTHENTICATED_USERS,
    {
      grantee: 'log-delivery',
      name: 'S3 log delivery group',
      groupUri: 'http://acs.amazonaws.com/groups/s3/LogDelivery',
    },
  ],
  object: [
    { grantee: 'owner', name: 'Object owner (your AWS account)', groupUri: null },
    EVERYONE,
    AUTHENTICATED_USERS,
  ],
};

export function findPermissions(grants: AclGrant[], grantee: AclGranteeType): AclPermission[] {
  return grants.find((grant) => grant.grantee === grantee)?.permissions ?? [];
}

export function getAccountGrants(grants: AclGrant[]): AclGrant[] {
  return grants.filter((grant) => grant.grantee === 'account');
}

/** The granted options of one column, for example "List, Write". */
export function describePermissions(permissions: AclPermission[], column: AclColumn): string {
  const granted = column.options.filter((option) => permissions.includes(option.permission));
  return granted.map((option) => option.label).join(', ');
}

/** One line per grantee with permissions, such as "S3 log delivery group: Objects Write". */
export function describeGrants(grants: AclGrant[], resourceType: AclResourceType): string[] {
  const grantees = [
    ...PREDEFINED_GRANTEES[resourceType].map(({ grantee, name }) => ({
      name,
      permissions: findPermissions(grants, grantee),
    })),
    ...getAccountGrants(grants).map(({ canonicalId, permissions }) => ({
      name: `Canonical ID ${canonicalId}`,
      permissions,
    })),
  ];
  return grantees.flatMap(({ name, permissions }) => {
    const columns = ACL_COLUMNS[resourceType]
      .map((column) => ({
        header: column.header,
        granted: describePermissions(permissions, column),
      }))
      .filter(({ granted }) => granted)
      .map(({ header, granted }) => `${header} ${granted}`);
    return columns.length > 0 ? [`${name}: ${columns.join('; ')}`] : [];
  });
}

/** Replaces the permissions of a predefined grantee, adding the grantee when it had none. */
export function withPermissions(
  grants: AclGrant[],
  grantee: AclGranteeType,
  permissions: AclPermission[],
): AclGrant[] {
  const hasGrant = grants.some((grant) => grant.grantee === grantee);
  if (!hasGrant) return [...grants, { grantee, canonicalId: null, permissions }];
  return grants.map((grant) => (grant.grantee === grantee ? { ...grant, permissions } : grant));
}

export function togglePermission(
  permissions: AclPermission[],
  permission: AclPermission,
  isGranted: boolean,
): AclPermission[] {
  const others = permissions.filter((candidate) => candidate !== permission);
  return isGranted ? [...others, permission] : others;
}

/** Whether anyone outside the account can use a grant. */
export function hasPublicGrant(grants: AclGrant[]): boolean {
  return (
    findPermissions(grants, 'everyone').length > 0 ||
    findPermissions(grants, 'authenticated-users').length > 0
  );
}

/** S3 canonical user IDs are 64 hexadecimal characters, in either case. */
const CANONICAL_ID_PATTERN = /^[0-9a-f]{64}$/i;

/**
 * The error under each "other account" row: its ID is missing, malformed or used twice, or it
 * has no permission, which would drop the row on save.
 */
export function getAccountGrantErrors(grants: AclGrant[]): (string | null)[] {
  const accountGrants = getAccountGrants(grants);
  const ids = accountGrants.map((grant) => (grant.canonicalId ?? '').trim());
  return ids.map((id, index) => {
    if (!id) return 'Enter the canonical user ID of the account.';
    if (!CANONICAL_ID_PATTERN.test(id)) {
      return 'Enter the 64 hexadecimal characters of a canonical user ID.';
    }
    if (ids.indexOf(id) < index) return 'This account is listed already.';
    return accountGrants[index]?.permissions.length
      ? null
      : 'Choose at least one permission for this account.';
  });
}
