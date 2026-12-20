import type { IAMClient } from '@aws-sdk/client-iam';
import { createServiceRole, deletePlaygroundServiceRole } from '../../shared/service-role.js';
import { CloudwatchRequestError } from '../cloudwatch-errors.js';
import type { Undo } from './alarm-action-access.js';

/** The service that runs a log alarm's scheduled query, and so assumes its role. */
export const LOG_ALARM_ROLE_PRINCIPAL = 'logs.amazonaws.com';
/** Marks the roles this form makes, so a failed create can delete only those. */
export const LOG_ALARM_ROLE_DESCRIPTION = 'Lets CloudWatch run the scheduled query of a log alarm';
const LOG_ALARM_ROLE_POLICY = 'PlaygroundLogAlarmQueryPolicy';
// GetQueryResults and StopQuery take no resource, so the policy names none; the alarm names
// the log groups it queries
const QUERY_ACTIONS = ['logs:StartQuery', 'logs:GetQueryResults', 'logs:StopQuery'];
const ROLE_EXISTS_ERROR = 'EntityAlreadyExistsException';
/**
 * The name a taken role name is reported with. Not a ValidationException: the app's error mapper
 * answers 409 for one that says "already exists", and the wizard reads a 409 as a taken alarm
 * name. An unknown name keeps the 400 it is given.
 */
export const ROLE_NAME_TAKEN_ERROR = 'RoleNameTakenException';
const HTTP_BAD_REQUEST = 400;

/** An existing role, or the name of a new role Playground creates for the alarm. */
export type LogAlarmRoleChoice = { roleArn: string } | { newRoleName: string };

export interface ResolvedRole {
  roleArn: string;
  /** Deletes the role when this call created it, for a put that fails afterwards. */
  undo: Undo;
}

export interface LogAlarmRoles {
  resolve(choice: LogAlarmRoleChoice): Promise<ResolvedRole>;
}

const NOTHING_TO_UNDO: Undo = async () => undefined;

/** Without IAM, only existing roles can be used. */
export const EXISTING_LOG_ALARM_ROLES_ONLY: LogAlarmRoles = {
  resolve: async (choice) => {
    if ('roleArn' in choice) return { roleArn: choice.roleArn, undo: NOTHING_TO_UNDO };
    throw new CloudwatchRequestError(
      'ValidationException',
      'Playground cannot create roles here. Choose an existing role.',
      HTTP_BAD_REQUEST,
    );
  },
};

export function createLogAlarmRoles(getIamClient: () => IAMClient): LogAlarmRoles {
  return {
    resolve: async (choice) => {
      if ('roleArn' in choice) return { roleArn: choice.roleArn, undo: NOTHING_TO_UNDO };
      const roleName = choice.newRoleName;
      try {
        const role = await createServiceRole(getIamClient(), {
          roleName,
          servicePrincipal: LOG_ALARM_ROLE_PRINCIPAL,
          description: LOG_ALARM_ROLE_DESCRIPTION,
          policyName: LOG_ALARM_ROLE_POLICY,
          statements: [{ Effect: 'Allow', Action: QUERY_ACTIONS, Resource: '*' }],
        });
        return {
          roleArn: role.arn,
          undo: () => deleteCreatedRole(getIamClient(), roleName),
        };
      } catch (error) {
        if (error instanceof Error && error.name === ROLE_EXISTS_ERROR) {
          // A 409 would read as a taken alarm name; the role name is the field to change
          throw new CloudwatchRequestError(
            ROLE_NAME_TAKEN_ERROR,
            `A role named ${roleName} already exists. Choose it as an existing role or enter another name.`,
            HTTP_BAD_REQUEST,
          );
        }
        // The role exists when only its policy failed
        await deleteCreatedRole(getIamClient(), roleName);
        throw error;
      }
    },
  };
}

/** Clean-up is best effort: the create's own error is the one to report. */
async function deleteCreatedRole(iam: IAMClient, roleName: string): Promise<void> {
  await deletePlaygroundServiceRole(iam, roleName, LOG_ALARM_ROLE_DESCRIPTION).catch(
    () => undefined,
  );
}
