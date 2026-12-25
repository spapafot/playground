import { ApiError, request } from '../api/client';
import {
  resolveServiceRoleArn,
  type ServiceRoleChoice,
  type ServiceRoleOption,
} from './service-role';

interface CreatedServiceRole {
  role: ServiceRoleOption;
  /** False when a role of that name already trusted the service. That role is kept. */
  created?: boolean;
}

interface SaveRules {
  /** More fields for the route that makes the role, such as what the role must be allowed to do. */
  details?: Record<string, string>;
  /** For a save that can fail after it stored the role: such a role stays. */
  isRoleInUse?: (roleArn: string) => Promise<boolean>;
}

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

async function createRole(
  roleName: string,
  serviceId: string,
  details: Record<string, string>,
): Promise<CreatedServiceRole> {
  try {
    return await request<CreatedServiceRole>(`/${serviceId}/service-roles`, {
      method: 'POST',
      body: { roleName, ...details },
    });
  } catch (error) {
    const { status, code, message } = toApiError(error);
    throw new ApiError(status, code, `Failed to create the service role: ${message}`);
  }
}

/** Nothing when the role is gone or in use, otherwise what stayed. */
async function deleteUnusedRole(
  { name, arn }: ServiceRoleOption,
  serviceId: string,
  isRoleInUse: (roleArn: string) => Promise<boolean>,
): Promise<string | null> {
  try {
    if (await isRoleInUse(arn)) return null;
    await request<void>(`/${serviceId}/service-roles/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    });
    return null;
  } catch (error) {
    return `The new service role ${name} could not be deleted again: ${messageOf(error)}`;
  }
}

/**
 * Runs `save` with the chosen service role. A new role is made first, because the save needs its
 * ARN, and deleted again when the save fails, so a refused form leaves no role behind. The service
 * needs DELETE /api/<service>/service-roles/<name>, which deletes only roles that Playground made.
 * Check what the form can find out itself before this call.
 */
export async function saveWithServiceRole<Result>(
  choice: ServiceRoleChoice,
  serviceId: string,
  save: (roleArn: string) => Promise<Result>,
  { details = {}, isRoleInUse = () => Promise.resolve(false) }: SaveRules = {},
): Promise<Result> {
  if (choice.mode === 'existing') return save(await resolveServiceRoleArn(choice, serviceId));
  const { role, created = true } = await createRole(choice.roleName, serviceId, details);
  try {
    return await save(role.arn);
  } catch (error) {
    const leftover = created ? await deleteUnusedRole(role, serviceId, isRoleInUse) : null;
    throw leftover ? new RoleLeftBehindError(toApiError(error), leftover) : error;
  }
}
