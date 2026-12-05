import { ApiError } from '../../../api/client';

const UNKNOWN_ERROR_CODE = 'UNKNOWN_ERROR';

/** resolveServiceRoleArn can throw a plain Error; the flash messages take an ApiError. */
export function asApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const message = error instanceof Error ? error.message : String(error);
  return new ApiError(0, UNKNOWN_ERROR_CODE, message);
}
