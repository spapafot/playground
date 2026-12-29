import type { IAMClient } from '@aws-sdk/client-iam';
import {
  createServiceRole,
  deletePlaygroundServiceRole,
  listServiceRoles,
  type ServiceRole,
} from '../shared/service-role.js';
import {
  type RolePermission,
  rolePermissions,
  type RoleUsage,
  toStatements,
} from './role-permissions.js';
import type { StepFunctionsContext } from './stepfunctions-common.js';

const SERVICE_PRINCIPAL = 'states.amazonaws.com';
const POLICY_NAME = 'PlaygroundStepFunctionsPolicy';
/** Marks the roles that Playground made, so a failed save deletes no other role. */
const ROLE_DESCRIPTION = 'Created by Playground as the execution role of a state machine';

export type NewRoleUsage = Omit<RoleUsage, 'region' | 'accountId'>;

export function listExecutionRoles(iam: IAMClient): Promise<ServiceRole[]> {
  return listServiceRoles(iam);
}

export async function previewPermissions(
  context: StepFunctionsContext,
  usage: NewRoleUsage,
): Promise<RolePermission[]> {
  const accountId = await context.getAccountId();
  return rolePermissions({ ...usage, accountId, region: context.region });
}

export async function createExecutionRole(
  context: StepFunctionsContext,
  roleName: string,
  usage: NewRoleUsage,
): Promise<ServiceRole> {
  return createServiceRole(context.iam(), {
    roleName,
    servicePrincipal: SERVICE_PRINCIPAL,
    description: ROLE_DESCRIPTION,
    policyName: POLICY_NAME,
    statements: toStatements(await previewPermissions(context, usage)),
  });
}

export function deleteExecutionRole(iam: IAMClient, roleName: string): Promise<void> {
  return deletePlaygroundServiceRole(iam, roleName, ROLE_DESCRIPTION);
}
