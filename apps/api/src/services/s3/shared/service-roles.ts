import {
  CreateRoleCommand,
  GetRoleCommand,
  ListRolesCommand,
  type Role,
} from '@aws-sdk/client-iam';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { deletePlaygroundServiceRole } from '../../shared/service-role.js';
import { collectPages, hasErrorName, toIso } from './s3-area-common.js';
import type { S3AreaContext } from './s3-area-context.js';

/** What the web's ServiceRoleField reads for each role. */
export interface ServiceRoleDto {
  name: string;
  arn: string;
  servicePrincipals: string[];
  createdAt: string | null;
}

export interface ServiceRoleArea {
  /** The services that assume the role, for example batchoperations.s3.amazonaws.com. */
  servicePrincipals: readonly string[];
  /** Actions the trust policy allows besides sts:AssumeRole. */
  extraTrustActions?: readonly string[];
  /** Ends the role's description "Created by Playground for ...". */
  purpose: string;
}

const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;

const createServiceRoleSchema = z.object({
  roleName: z.string().regex(ROLE_NAME_PATTERN, 'Enter a valid role name'),
});

/** POST /service-roles: created is false when a role of that name already trusted the service. */
export interface CreatedServiceRole {
  role: ServiceRoleDto;
  created: boolean;
}

function roleDescription(area: ServiceRoleArea): string {
  return `Created by Playground for ${area.purpose}`;
}

interface TrustStatement {
  Principal?: { Service?: string | string[] } | string;
}

/** IAM returns trust policies URL-encoded; a policy that cannot be read trusts no service. */
export function readServicePrincipals(encodedPolicy: string | undefined): string[] {
  if (!encodedPolicy) return [];
  try {
    const policy = JSON.parse(decodeURIComponent(encodedPolicy)) as {
      Statement?: TrustStatement | TrustStatement[];
    };
    return [policy.Statement ?? []].flat().flatMap((statement) => {
      const principal = statement.Principal;
      if (typeof principal !== 'object' || principal === null) return [];
      return [principal.Service ?? []].flat();
    });
  } catch {
    return [];
  }
}

function toServiceRoleDto(role: Role): ServiceRoleDto {
  return {
    name: role.RoleName ?? '',
    arn: role.Arn ?? '',
    servicePrincipals: readServicePrincipals(role.AssumeRolePolicyDocument),
    createdAt: toIso(role.CreateDate),
  };
}

async function listServiceRoles(context: S3AreaContext): Promise<ServiceRoleDto[]> {
  const roles = await collectPages(async (Marker) => {
    const page = await context.iam().send(new ListRolesCommand({ Marker }));
    return { items: page.Roles, nextToken: page.IsTruncated ? page.Marker : undefined };
  });
  return roles.map(toServiceRoleDto);
}

/**
 * The role of that name, when it already trusts the area's service. A form that failed after it
 * created its role sends the same name again, which must not end in "already exists".
 */
async function findTrustingRole(
  context: S3AreaContext,
  area: ServiceRoleArea,
  roleName: string,
): Promise<ServiceRoleDto | null> {
  const { Role: role } = await context.iam().send(new GetRoleCommand({ RoleName: roleName }));
  const existing = role ? toServiceRoleDto(role) : null;
  const trusted = existing?.servicePrincipals ?? [];
  return area.servicePrincipals.every((principal) => trusted.includes(principal)) ? existing : null;
}

async function createServiceRole(
  context: S3AreaContext,
  area: ServiceRoleArea,
  roleName: string,
): Promise<CreatedServiceRole> {
  const trustPolicy = {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { Service: area.servicePrincipals },
        Action: ['sts:AssumeRole', ...(area.extraTrustActions ?? [])],
      },
    ],
  };
  try {
    const response = await context.iam().send(
      new CreateRoleCommand({
        RoleName: roleName,
        AssumeRolePolicyDocument: JSON.stringify(trustPolicy),
        Description: roleDescription(area),
      }),
    );
    const role = {
      name: response.Role?.RoleName ?? roleName,
      arn: response.Role?.Arn ?? '',
      servicePrincipals: [...area.servicePrincipals],
      createdAt: toIso(response.Role?.CreateDate),
    };
    return { role, created: true };
  } catch (error) {
    if (!hasErrorName(error, 'EntityAlreadyExistsException')) throw error;
    const existingRole = await findTrustingRole(context, area, roleName);
    if (!existingRole) throw error;
    return { role: existingRole, created: false };
  }
}

/**
 * GET, POST and DELETE /service-roles for an area whose forms take an IAM role. Mount it under
 * the area's own path: the web asks "s3/<area>/service-roles", and each area's new roles trust
 * its service.
 */
export function createServiceRoleRoutes(context: S3AreaContext, area: ServiceRoleArea): Hono {
  return new Hono()
    .get('/service-roles', async (c) => c.json({ roles: await listServiceRoles(context) }))
    .post('/service-roles', validate('json', createServiceRoleSchema), async (c) =>
      c.json(await createServiceRole(context, area, c.req.valid('json').roleName), 201),
    )
    .delete(
      '/service-roles/:roleName',
      validate('param', z.object({ roleName: z.string().regex(ROLE_NAME_PATTERN) })),
      async (c) => {
        // Only roles that this area made: a form deletes its new role when its create fails
        const { roleName } = c.req.valid('param');
        await deletePlaygroundServiceRole(context.iam(), roleName, roleDescription(area));
        return c.body(null, 204);
      },
    );
}
