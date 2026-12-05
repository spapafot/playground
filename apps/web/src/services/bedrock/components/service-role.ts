import {
  resolveServiceRoleArn as resolveRoleArn,
  type ServiceRoleChoice,
} from '../../../components/service-role';

export {
  serviceRoleError,
  type ServiceRoleChoice,
  suggestRoleName,
} from '../../../components/service-role';

/** The role ARN to send; a new role is created first (it trusts bedrock.amazonaws.com). */
export function resolveServiceRoleArn(choice: ServiceRoleChoice): Promise<string> {
  return resolveRoleArn(choice, 'bedrock');
}
