import { ApiError, isUnsupported, request } from '../../../api/client';
import {
  RoleLeftBehindError,
  saveWithServiceRole,
} from '../../../components/save-with-service-role';
import type { ServiceRoleChoice } from '../../../components/service-role';
import { AGENTCORE_SERVICE_ID } from '../agentcore-api';

export {
  serviceRoleError,
  type ServiceRoleChoice,
  suggestRoleName,
} from '../../../components/service-role';

// IAM reads these as more than the characters of an object key
const NOT_FOR_PERMISSIONS_PATTERN = /[*?]|\$\{/;

/** A new role gets permission for the objects under the S3 URI of a form, where IAM can name them. */
export function newRoleUriError(role: ServiceRoleChoice, s3Uri: string): string | null {
  return role.mode === 'new' && NOT_FOR_PERMISSIONS_PATTERN.test(s3Uri)
    ? "A new service role can't get permission for an S3 URI with *, ? or ${. Enter another S3 URI or use an existing service role."
    : null;
}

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
  /** The role of a harness may read these skills. */
  skillS3Uris?: string[];
}

const rolePath = (roleName: string) =>
  `/${AGENTCORE_SERVICE_ID}/service-roles/${encodeURIComponent(roleName)}`;

/** Another save with the same new role can have gone through meanwhile. */
async function isRoleInUse(roleArn: string): Promise<boolean> {
  const roleName = roleArn.split('/').at(-1) ?? '';
  const { inUse } = await request<{ inUse: boolean }>(`${rolePath(roleName)}/usage`);
  return inUse;
}

/** Whether the save certainly stored nothing. */
export function isRefusal(error: unknown): error is ApiError {
  if (!(error instanceof ApiError)) return false;
  return isUnsupported(error) || (error.status >= 400 && error.status < 500);
}

/**
 * A role that Playground made before is used again, with what this save needs added. The role stays
 * when the save is refused, but not what was added.
 */
async function takeBackPermissions(
  roleName: string,
  permissionId: string,
  saveError: ApiError,
): Promise<void> {
  try {
    await request<void>(`${rolePath(roleName)}/permissions/${permissionId}`, { method: 'DELETE' });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new RoleLeftBehindError(
      saveError,
      `The service role ${roleName} kept the permissions that it got for this save: ${reason}`,
    );
  }
}

/**
 * Runs `save` with the ARN of the chosen role. A new role is made first (it trusts
 * bedrock-agentcore), and deleted again when the save is refused and nothing else has it by then.
 */
export async function saveWithRole<Result>(
  role: ServiceRoleChoice,
  save: (roleArn: string) => Promise<Result>,
  { recordingS3Uri, skillS3Uris = [] }: ServiceRoleDetails = {},
): Promise<Result> {
  const permissions = {
    ...(recordingS3Uri ? { recordingS3Uri } : {}),
    ...(skillS3Uris.length > 0 ? { skillS3Uris } : {}),
  };
  if (role.mode === 'existing' || Object.keys(permissions).length === 0) {
    return saveWithServiceRole(role, AGENTCORE_SERVICE_ID, save, { isRoleInUse });
  }
  const permissionId = crypto.randomUUID();
  try {
    return await saveWithServiceRole(role, AGENTCORE_SERVICE_ID, save, {
      details: { ...permissions, permissionId },
      isRoleInUse,
    });
  } catch (error) {
    // A role that stayed behind as a whole is named already
    if (isRefusal(error) && !(error instanceof RoleLeftBehindError)) {
      await takeBackPermissions(role.roleName, permissionId, error);
    }
    throw error;
  }
}

/** The same for a form without a role, or for an edit form whose role the user left alone. */
export function saveWithOptionalRole<Result>(
  role: ServiceRoleChoice | undefined,
  save: (roleArn?: string) => Promise<Result>,
  details?: ServiceRoleDetails,
): Promise<Result> {
  return role ? saveWithRole(role, save, details) : save();
}
