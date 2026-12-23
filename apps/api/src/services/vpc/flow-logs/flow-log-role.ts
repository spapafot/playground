import { GetRoleCommand, type IAMClient } from '@aws-sdk/client-iam';
import { createServiceRole, deletePlaygroundServiceRole } from '../../shared/service-role.js';
import { VpcRequestError } from '../vpc-errors.js';

export const FLOW_LOGS_PRINCIPAL = 'vpc-flow-logs.amazonaws.com';
/** Marks the roles this form makes, so a failed create deletes only its own role. */
export const FLOW_LOGS_ROLE_DESCRIPTION =
  'Lets VPC Flow Logs write to CloudWatch Logs. Made by Playground.';
const POLICY_NAME = 'PlaygroundVpcFlowLogsPolicy';
/** The actions the VPC user guide lists for the role. */
const LOGS_ACTIONS = [
  'logs:CreateLogGroup',
  'logs:CreateLogStream',
  'logs:PutLogEvents',
  'logs:DescribeLogGroups',
  'logs:DescribeLogStreams',
];
const MISSING_ROLE_ERROR = 'NoSuchEntityException';
const ROLE_EXISTS_ERROR = 'EntityAlreadyExistsException';
const HTTP_BAD_REQUEST = 400;

/** An existing role, or the name of a new one that is created first. */
export type FlowLogRole = { roleArn: string } | { newRoleName: string };

interface ResolvedRole {
  roleArn: string;
  /** Deletes the role again when it was made for a flow log that could not be created. */
  undo: () => Promise<void>;
}

async function roleExists(iam: IAMClient, roleName: string | undefined): Promise<boolean> {
  try {
    await iam.send(new GetRoleCommand({ RoleName: roleName }));
    return true;
  } catch (error) {
    if (error instanceof Error && error.name === MISSING_ROLE_ERROR) return false;
    throw error;
  }
}

async function assertRoleExists(iam: IAMClient, roleArn: string): Promise<void> {
  if (await roleExists(iam, roleArn.split('/').at(-1))) return;
  throw new VpcRequestError(
    'InvalidRole',
    `The IAM role ${roleArn} does not exist.`,
    HTTP_BAD_REQUEST,
  );
}

function roleNameTaken(roleName: string): VpcRequestError {
  return new VpcRequestError(
    'RoleNameTaken',
    `A role named ${roleName} already exists. Choose it as an existing role or enter another name.`,
    HTTP_BAD_REQUEST,
  );
}

async function createRole(iam: IAMClient, roleName: string): Promise<ResolvedRole> {
  // Looked up first, so a role that was there before is never deleted after a failure
  if (await roleExists(iam, roleName)) throw roleNameTaken(roleName);
  // Best effort: the error of the create is the one to report
  const undo = () =>
    deletePlaygroundServiceRole(iam, roleName, FLOW_LOGS_ROLE_DESCRIPTION).catch(() => undefined);
  try {
    const role = await createServiceRole(iam, {
      roleName,
      servicePrincipal: FLOW_LOGS_PRINCIPAL,
      description: FLOW_LOGS_ROLE_DESCRIPTION,
      policyName: POLICY_NAME,
      statements: [{ Effect: 'Allow', Action: LOGS_ACTIONS, Resource: '*' }],
    });
    return { roleArn: role.arn, undo };
  } catch (error) {
    if (error instanceof Error && error.name === ROLE_EXISTS_ERROR) {
      throw roleNameTaken(roleName);
    }
    // The role exists when only its policy failed
    await undo();
    throw error;
  }
}

/**
 * The role a flow log writes with. CreateFlowLogs accepts a role that does not exist and reports
 * SUCCESS for it, so an existing role is looked up first.
 */
export async function resolveFlowLogRole(iam: IAMClient, role: FlowLogRole): Promise<ResolvedRole> {
  if ('newRoleName' in role) return createRole(iam, role.newRoleName);
  await assertRoleExists(iam, role.roleArn);
  return { roleArn: role.roleArn, undo: async () => undefined };
}
