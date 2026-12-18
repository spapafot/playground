import { ApiError } from '../../../api/client';

const HTTP_CONFLICT = 409;

/** A name the API refused because a resource has it already. */
export interface RejectedName {
  name: string;
  message: string;
}

export function isConflict(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === HTTP_CONFLICT;
}

/** The refusal belongs on the Name field for as long as the field holds the refused name. */
export function rejectedNameError(rejected: RejectedName | null, name: string): string | undefined {
  return rejected !== null && rejected.name === name.trim() ? rejected.message : undefined;
}
