import {
  CreateAccessGrantCommand,
  CreateAccessGrantsLocationCommand,
  DeleteAccessGrantCommand,
  DeleteAccessGrantsLocationCommand,
  ListAccessGrantsCommand,
  ListAccessGrantsLocationsCommand,
  UpdateAccessGrantsLocationCommand,
} from '@aws-sdk/client-s3-control';
import { collectPages, toIso } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';

export const GRANTEE_TYPES = ['IAM', 'DIRECTORY_USER', 'DIRECTORY_GROUP', 'ATTRIBUTE'] as const;
export type GranteeType = (typeof GRANTEE_TYPES)[number];
export const GRANT_PERMISSIONS = ['READ', 'WRITE', 'READWRITE'] as const;
export type GrantPermission = (typeof GRANT_PERMISSIONS)[number];

export interface AccessGrantsLocation {
  /** "default" for the location s3://. */
  id: string;
  arn: string;
  /** For example "s3://demo/logs/". */
  scope: string;
  roleArn: string;
  creationDate: string | null;
}

export interface AccessGrant {
  id: string;
  arn: string;
  locationId: string;
  /** The location's scope with the grant's own subprefix. */
  scope: string;
  permission: GrantPermission;
  granteeType: GranteeType;
  granteeId: string;
  creationDate: string | null;
}

export interface CreateAccessGrantInput {
  locationId: string;
  subprefix?: string;
  /** The subprefix names one object instead of a prefix. */
  isObject?: boolean;
  permission: GrantPermission;
  granteeType: GranteeType;
  granteeId: string;
}

export async function listLocations(context: S3AreaContext): Promise<AccessGrantsLocation[]> {
  const AccountId = await context.accountId();
  const locations = await collectPages(async (NextToken) => {
    const page = await context
      .s3Control()
      .send(new ListAccessGrantsLocationsCommand({ AccountId, NextToken }));
    return { items: page.AccessGrantsLocationsList, nextToken: page.NextToken };
  });
  return locations.map((location) => ({
    id: location.AccessGrantsLocationId ?? '',
    arn: location.AccessGrantsLocationArn ?? '',
    scope: location.LocationScope ?? '',
    roleArn: location.IAMRoleArn ?? '',
    creationDate: toIso(location.CreatedAt),
  }));
}

export async function registerLocation(
  context: S3AreaContext,
  { scope, roleArn }: { scope: string; roleArn: string },
): Promise<{ id: string }> {
  const response = await context.s3Control().send(
    new CreateAccessGrantsLocationCommand({
      AccountId: await context.accountId(),
      LocationScope: scope,
      IAMRoleArn: roleArn,
    }),
  );
  return { id: response.AccessGrantsLocationId ?? '' };
}

export async function setLocationRole(
  context: S3AreaContext,
  id: string,
  roleArn: string,
): Promise<void> {
  await context.s3Control().send(
    new UpdateAccessGrantsLocationCommand({
      AccountId: await context.accountId(),
      AccessGrantsLocationId: id,
      IAMRoleArn: roleArn,
    }),
  );
}

export async function deregisterLocation(context: S3AreaContext, id: string): Promise<void> {
  await context.s3Control().send(
    new DeleteAccessGrantsLocationCommand({
      AccountId: await context.accountId(),
      AccessGrantsLocationId: id,
    }),
  );
}

export async function listGrants(context: S3AreaContext): Promise<AccessGrant[]> {
  const AccountId = await context.accountId();
  const grants = await collectPages(async (NextToken) => {
    const page = await context
      .s3Control()
      .send(new ListAccessGrantsCommand({ AccountId, NextToken }));
    return { items: page.AccessGrantsList, nextToken: page.NextToken };
  });
  return grants.map((grant) => ({
    id: grant.AccessGrantId ?? '',
    arn: grant.AccessGrantArn ?? '',
    locationId: grant.AccessGrantsLocationId ?? '',
    scope: grant.GrantScope ?? '',
    permission: grant.Permission ?? 'READ',
    granteeType: grant.Grantee?.GranteeType ?? 'IAM',
    granteeId: grant.Grantee?.GranteeIdentifier ?? '',
    creationDate: toIso(grant.CreatedAt),
  }));
}

export async function createGrant(
  context: S3AreaContext,
  { locationId, subprefix, isObject, permission, granteeType, granteeId }: CreateAccessGrantInput,
): Promise<{ id: string }> {
  const response = await context.s3Control().send(
    new CreateAccessGrantCommand({
      AccountId: await context.accountId(),
      AccessGrantsLocationId: locationId,
      AccessGrantsLocationConfiguration: subprefix ? { S3SubPrefix: subprefix } : undefined,
      S3PrefixType: isObject ? 'Object' : undefined,
      Permission: permission,
      Grantee: { GranteeType: granteeType, GranteeIdentifier: granteeId },
    }),
  );
  return { id: response.AccessGrantId ?? '' };
}

export async function deleteGrant(context: S3AreaContext, id: string): Promise<void> {
  await context.s3Control().send(
    new DeleteAccessGrantCommand({
      AccountId: await context.accountId(),
      AccessGrantId: id,
    }),
  );
}
