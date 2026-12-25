import { ApiError, request } from '../../../api/client';
import { resolveServiceRoleArn, type ServiceRoleChoice } from '../../../components/service-role';

export {
  serviceRoleError,
  type ServiceRoleChoice,
  suggestRoleName,
} from '../../../components/service-role';

const SERVICE_ID = 'bedrock';

/** A save was refused, and the role that was made for it is still there. */
export class RoleLeftBehindError extends ApiError {
  /** Says which role stayed and why. */
  readonly leftover: string;

  constructor(saveError: ApiError, leftover: string) {
    super(saveError.status, saveError.code, `${saveError.message} ${leftover}`);
    this.name = 'RoleLeftBehindError';
    this.leftover = leftover;
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError(0, 'UNKNOWN_ERROR', messageOf(error));
}

async function createRole(choice: ServiceRoleChoice): Promise<string> {
  try {
    return await resolveServiceRoleArn(choice, SERVICE_ID);
  } catch (error) {
    const { status, code, message } = toApiError(error);
    throw new ApiError(status, code, `Failed to create the service role: ${message}`);
  }
}

/** Nothing when the role is gone or in use, otherwise what stayed. */
async function deleteUnusedRole(
  roleName: string,
  isRoleInUse: () => Promise<boolean>,
): Promise<string | null> {
  try {
    if (await isRoleInUse()) return null;
    await request<void>(`/${SERVICE_ID}/service-roles/${encodeURIComponent(roleName)}`, {
      method: 'DELETE',
    });
    return null;
  } catch (error) {
    return `The new service role ${roleName} could not be deleted again: ${messageOf(error)}`;
  }
}

/**
 * Runs `save` with the chosen role. A new role is made first, because Bedrock refuses one that does
 * not exist, and deleted again when the save fails, so a refused form leaves no role behind.
 * `isRoleInUse` is for a save that can fail after it stored the role; such a role stays.
 */
export async function saveWithServiceRole<Result>(
  choice: ServiceRoleChoice,
  save: (roleArn: string) => Promise<Result>,
  isRoleInUse: (roleArn: string) => Promise<boolean> = () => Promise.resolve(false),
): Promise<Result> {
  if (choice.mode === 'existing') return save(await resolveServiceRoleArn(choice, SERVICE_ID));
  const roleArn = await createRole(choice);
  try {
    return await save(roleArn);
  } catch (error) {
    const leftover = await deleteUnusedRole(choice.roleName, () => isRoleInUse(roleArn));
    throw leftover ? new RoleLeftBehindError(toApiError(error), leftover) : error;
  }
}
