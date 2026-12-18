import { ApiError } from '../../../api/client';

const DASHBOARD_NAME_PATTERN = /^[0-9A-Za-z_-]{1,255}$/;
const HTTP_CONFLICT = 409;

export const DASHBOARD_NAME_CONSTRAINT =
  'Valid characters in dashboard names include "0-9A-Za-z-_".';

/** The Name field's error, or undefined for a valid name. */
export function dashboardNameError(name: string): string | undefined {
  return DASHBOARD_NAME_PATTERN.test(name) ? undefined : DASHBOARD_NAME_CONSTRAINT;
}

/** A taken name belongs on the Name field rather than in a flash. */
export function takenNameError(error: unknown, name: string): string | undefined {
  return error instanceof ApiError && error.status === HTTP_CONFLICT
    ? `A dashboard named ${name} already exists.`
    : undefined;
}
