import { GetAccountCommand, UpdateAccountCommand } from '@aws-sdk/client-api-gateway';
import {
  createServiceRole,
  deletePlaygroundServiceRole,
  listServiceRoles,
  type ServiceRole,
} from '../../shared/service-role.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { type AccountSettings, toAccountSettings } from '../rest-apis/rest-api-mappers.js';

const API_GATEWAY_PRINCIPAL = 'apigateway.amazonaws.com';
/** Marks the roles this form makes, so a failed save deletes only its own role. */
export const LOGS_ROLE_DESCRIPTION = 'Lets API Gateway write CloudWatch logs. Made by Playground.';
const LOGS_POLICY_NAME = 'PushToCloudWatchLogs';
/** The actions of AWS's AmazonAPIGatewayPushToCloudWatchLogs managed policy. */
const LOGS_ACTIONS = [
  'logs:CreateLogGroup',
  'logs:CreateLogStream',
  'logs:DescribeLogGroups',
  'logs:DescribeLogStreams',
  'logs:PutLogEvents',
  'logs:GetLogEvents',
  'logs:FilterLogEvents',
];

export type CloudWatchRoleChoice =
  { mode: 'existing'; roleArn: string } | { mode: 'new'; roleName: string } | { mode: 'none' };

/** API Gateway's account settings, shared by REST, HTTP and WebSocket APIs in the Region. */
export function createAccountService(context: ApigatewayContext) {
  async function getAccount(): Promise<AccountSettings> {
    return toAccountSettings(await context.rest().send(new GetAccountCommand({})));
  }

  async function setCloudWatchRoleArn(roleArn: string): Promise<AccountSettings> {
    return toAccountSettings(
      await context.rest().send(
        new UpdateAccountCommand({
          patchOperations: [{ op: 'replace', path: '/cloudwatchRoleArn', value: roleArn }],
        }),
      ),
    );
  }

  /**
   * Sets or removes the role API Gateway uses to write CloudWatch logs. A new role is made first
   * and deleted again when API Gateway refuses it.
   */
  async function updateCloudWatchRole(choice: CloudWatchRoleChoice): Promise<AccountSettings> {
    if (choice.mode === 'none') return setCloudWatchRoleArn('');
    if (choice.mode === 'existing') return setCloudWatchRoleArn(choice.roleArn);
    const role = await createServiceRole(context.iam(), {
      roleName: choice.roleName,
      servicePrincipal: API_GATEWAY_PRINCIPAL,
      description: LOGS_ROLE_DESCRIPTION,
      policyName: LOGS_POLICY_NAME,
      statements: [{ Effect: 'Allow', Action: LOGS_ACTIONS, Resource: '*' }],
    });
    try {
      return await setCloudWatchRoleArn(role.arn);
    } catch (error) {
      await deletePlaygroundServiceRole(context.iam(), role.name, LOGS_ROLE_DESCRIPTION).catch(
        () => undefined,
      );
      throw error;
    }
  }

  async function listRoles(): Promise<ServiceRole[]> {
    return listServiceRoles(context.iam());
  }

  return { getAccount, updateCloudWatchRole, listRoles };
}

export type AccountService = ReturnType<typeof createAccountService>;
