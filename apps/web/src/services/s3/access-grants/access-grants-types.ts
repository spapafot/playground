import type { TagMap } from '../s3-types';

export interface AccessGrantsInstance {
  id: string;
  arn: string;
  creationDate: string | null;
  policy: string | null;
  tags: TagMap;
}

/** The resources below the instance that carry their own tags. */
export type GrantsResourceKind = 'locations' | 'grants';

export interface AccessGrantsLocation {
  id: string;
  arn: string;
  /** "s3://", or the URI of a bucket or a prefix. */
  scope: string;
  roleArn: string;
  creationDate: string | null;
}

export type GranteeType = 'IAM' | 'DIRECTORY_USER' | 'DIRECTORY_GROUP' | 'ATTRIBUTE';
export type GrantPermission = 'READ' | 'WRITE' | 'READWRITE';

export interface AccessGrant {
  id: string;
  arn: string;
  locationId: string;
  scope: string;
  permission: GrantPermission;
  granteeType: GranteeType;
  granteeId: string;
  creationDate: string | null;
}

export interface CreateAccessGrantInput {
  locationId: string;
  subprefix?: string;
  isObject?: boolean;
  permission: GrantPermission;
  granteeType: GranteeType;
  granteeId: string;
}
