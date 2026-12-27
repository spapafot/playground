import { saveWithServiceRole } from '../../../components/save-with-service-role';
import type { ServiceRoleChoice } from '../../../components/service-role';
import { AGENTCORE_SERVICE_ID } from '../agentcore-api';

export {
  serviceRoleError,
  type ServiceRoleChoice,
  suggestRoleName,
} from '../../../components/service-role';

/** What the field says, to name the stored role that a save replaces. */
export function describeServiceRole(role: ServiceRoleChoice): string {
  return role.mode === 'new' ? role.roleName : (role.roleArn ?? '');
}

/** The input of a create with the choice of its role, in place of the ARN in `Field`. */
export type WithRole<Input, Field extends PropertyKey = 'roleArn'> = Omit<Input, Field> & {
  role: ServiceRoleChoice;
};

/** The same where the role is optional, or for an update, when the user left the role alone. */
export type WithOptionalRole<Input, Field extends PropertyKey = 'roleArn'> = Omit<Input, Field> & {
  role?: ServiceRoleChoice;
};

/** What a new role must be allowed to do. */
export interface ServiceRoleDetails {
  /** A browser's execution role may write its session recordings under this location. */
  recordingS3Uri?: string;
}

/**
 * Runs `save` with the ARN of the chosen role. A new role is made first (it trusts
 * bedrock-agentcore), and deleted again when the save is refused.
 */
export function saveWithRole<Result>(
  role: ServiceRoleChoice,
  save: (roleArn: string) => Promise<Result>,
  { recordingS3Uri }: ServiceRoleDetails = {},
): Promise<Result> {
  return saveWithServiceRole(role, AGENTCORE_SERVICE_ID, save, {
    details: recordingS3Uri ? { recordingS3Uri } : {},
  });
}

/** The same for a form without a role, or for an edit form whose role the user left alone. */
export function saveWithOptionalRole<Result>(
  role: ServiceRoleChoice | undefined,
  save: (roleArn?: string) => Promise<Result>,
  details?: ServiceRoleDetails,
): Promise<Result> {
  return role ? saveWithRole(role, save, details) : save();
}
