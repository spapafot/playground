import {
  resolveServiceRoleArn as resolveRoleArn,
  type ServiceRoleChoice,
} from '../../../components/service-role';
import { AGENTCORE_SERVICE_ID } from '../agentcore-api';

export {
  serviceRoleError,
  type ServiceRoleChoice,
  suggestRoleName,
} from '../../../components/service-role';

/** The role ARN to send; a new role is created first (it trusts bedrock-agentcore). */
export function resolveServiceRoleArn(choice: ServiceRoleChoice): Promise<string> {
  return resolveRoleArn(choice, AGENTCORE_SERVICE_ID);
}
