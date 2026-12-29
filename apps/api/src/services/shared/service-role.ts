import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  GetRoleCommand,
  type IAMClient,
  ListRolePoliciesCommand,
  paginateListRoles,
  PutRolePolicyCommand,
  type Role,
} from '@aws-sdk/client-iam';
import { withReportedRollback } from './reported-rollback.js';

const POLICY_VERSION = '2012-10-17';
const HTTP_BAD_REQUEST = 400;

export interface ServiceRole {
  name: string;
  arn: string;
  /** The services the trust policy lets assume the role, for example sns.amazonaws.com. */
  servicePrincipals: string[];
  createdAt: string | null;
}

export interface PermissionStatement {
  Effect: 'Allow';
  Action: string[];
  Resource: string | string[];
  Condition?: Record<string, Record<string, string>>;
}

export interface CreateServiceRoleInput {
  roleName: string;
  servicePrincipal: string;
  description: string;
  /** The inline policy of the role. A role without statements gets no policy. */
  policyName: string;
  statements: PermissionStatement[];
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
    const statements = Array.isArray(policy.Statement) ? policy.Statement : [policy.Statement];
    return statements.flatMap((statement) => {
      const principal = statement?.Principal;
      if (typeof principal !== 'object' || principal === null) return [];
      const service = principal.Service;
      if (service === undefined) return [];
      return Array.isArray(service) ? service : [service];
    });
  } catch {
    return [];
  }
}

function toServiceRole(role: Role | undefined): ServiceRole {
  return {
    name: role?.RoleName ?? '',
    arn: role?.Arn ?? '',
    servicePrincipals: readServicePrincipals(role?.AssumeRolePolicyDocument),
    createdAt: role?.CreateDate?.toISOString() ?? null,
  };
}

export async function listServiceRoles(iam: IAMClient): Promise<ServiceRole[]> {
  const roles: ServiceRole[] = [];
  for await (const page of paginateListRoles({ client: iam }, {})) {
    roles.push(...(page.Roles ?? []).map(toServiceRole));
  }
  return roles;
}

async function putPermissions(iam: IAMClient, input: CreateServiceRoleInput): Promise<void> {
  if (input.statements.length === 0) return;
  await iam.send(
    new PutRolePolicyCommand({
      RoleName: input.roleName,
      PolicyName: input.policyName,
      PolicyDocument: JSON.stringify({ Version: POLICY_VERSION, Statement: input.statements }),
    }),
  );
}

/**
 * The console's "Create a new role": a role the service can assume, with the given permissions. When
 * IAM refuses the permissions, the role goes again, so the same name works for the next try.
 */
export async function createServiceRole(
  iam: IAMClient,
  input: CreateServiceRoleInput,
): Promise<ServiceRole> {
  const trustPolicy = {
    Version: POLICY_VERSION,
    Statement: [
      {
        Effect: 'Allow',
        Principal: { Service: input.servicePrincipal },
        Action: 'sts:AssumeRole',
      },
    ],
  };
  return withReportedRollback('Delete it in IAM.', async (onFailure) => {
    const response = await iam.send(
      new CreateRoleCommand({
        RoleName: input.roleName,
        AssumeRolePolicyDocument: JSON.stringify(trustPolicy),
        Description: input.description,
      }),
    );
    onFailure(
      () => iam.send(new DeleteRoleCommand({ RoleName: input.roleName })),
      `The new role ${input.roleName} was kept.`,
    );
    await putPermissions(iam, input);
    return { ...toServiceRole(response.Role), servicePrincipals: [input.servicePrincipal] };
  });
}

/**
 * Deletes a role that Playground made, with its inline policies: a form calls it when its create
 * fails after it made the role. Playground marks its roles with their description, so a role
 * with any other description is refused and kept.
 */
export async function deletePlaygroundServiceRole(
  iam: IAMClient,
  roleName: string,
  description: string,
): Promise<void> {
  const { Role: role } = await iam.send(new GetRoleCommand({ RoleName: roleName }));
  if (role?.Description !== description) {
    throw Object.assign(
      new Error(`Role ${roleName} wasn't made by Playground for this form, so it is kept.`),
      { name: 'ValidationException', $metadata: { httpStatusCode: HTTP_BAD_REQUEST } },
    );
  }
  const { PolicyNames = [] } = await iam.send(new ListRolePoliciesCommand({ RoleName: roleName }));
  for (const policyName of PolicyNames) {
    await iam.send(new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: policyName }));
  }
  await iam.send(new DeleteRoleCommand({ RoleName: roleName }));
}

/** Like createServiceRole, but a role that exists already is used again. */
export async function ensureServiceRole(
  iam: IAMClient,
  input: CreateServiceRoleInput,
): Promise<ServiceRole> {
  try {
    const response = await iam.send(new GetRoleCommand({ RoleName: input.roleName }));
    return toServiceRole(response.Role);
  } catch (error) {
    if (!(error instanceof Error) || error.name !== 'NoSuchEntityException') throw error;
    return createServiceRole(iam, input);
  }
}
