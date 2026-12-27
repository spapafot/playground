import { ApiError, request } from '../api/client';
import {
  resolveServiceRoleArn,
  type ServiceRoleChoice,
  type ServiceRoleOption,
} from './service-role';

const NOT_IMPLEMENTED_STATUS = 501;

interface CreatedServiceRole {
  role: ServiceRoleOption;
  /** False when a role of that name already trusted the service. That role is kept. */
  created?: boolean;
}

interface SaveRules {
  /** More fields for the route that makes the role, such as what the role must be allowed to do. */
  details?: Record<string, string | string[]>;
  /** For a save of several steps that can be refused after one of them stored the role. */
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
  details: Record<string, string | string[]>,
): Promise<CreatedServiceRole> {
  try {
    return await request<CreatedServiceRole>(`/${serviceId}/service-roles`, {
      method: 'POST',
      body: { roleName, ...details },
    });
  } catch (error) {
    const apiError = toApiError(error);
    const { status, code, message } = apiError;
    // Some services use a role of that name again, the others answer that it exists already
    const hint = isRefusal(apiError)
      ? ''
      : ` The role ${roleName} may exist all the same. Save again to use it, or choose it as an existing role if its name is taken.`;
    throw new ApiError(status, code, `Failed to create the service role: ${message}${hint}`);
  }
}

/**
 * Whether the request certainly stored nothing. After a broken connection or a server error it may
 * have gone through.
 */
function isRefusal({ status }: ApiError): boolean {
  return (status >= 400 && status < 500) || status === NOT_IMPLEMENTED_STATUS;
}

/** Nothing when the role is gone or in use, otherwise what stayed. */
async function deleteUnusedRole(
  { name, arn }: ServiceRoleOption,
  serviceId: string,
  saveError: ApiError,
  isRoleInUse: (roleArn: string) => Promise<boolean>,
): Promise<string | null> {
  if (!isRefusal(saveError)) {
    return `The new service role ${name} was kept, because the save may have gone through. If nothing uses the role, delete it in IAM.`;
  }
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
 * ARN, and deleted again when the save is refused, so such a form leaves no role behind. The service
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
    if (!created) throw error;
    const saveError = toApiError(error);
    const leftover = await deleteUnusedRole(role, serviceId, saveError, isRoleInUse);
    throw leftover ? new RoleLeftBehindError(saveError, leftover) : error;
  }
}
