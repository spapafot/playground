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

/** What a new role must be allowed to do. */
export interface ServiceRoleDetails {
  /** A browser's execution role may write its session recordings under this location. */
  recordingS3Uri?: string;
}

/** The role ARN to send; a new role is created first (it trusts bedrock-agentcore). */
export function resolveServiceRoleArn(
  choice: ServiceRoleChoice,
  details: ServiceRoleDetails = {},
): Promise<string> {
  const fields: Record<string, string> = details.recordingS3Uri
    ? { recordingS3Uri: details.recordingS3Uri }
    : {};
  return resolveRoleArn(choice, AGENTCORE_SERVICE_ID, fields);
}
