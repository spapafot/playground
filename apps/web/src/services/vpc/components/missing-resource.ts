import { ApiError, isNotFound } from '../../../api/client';

const HTTP_BAD_REQUEST = 400;
const VALIDATION_ERROR_CODE = 'VALIDATION_ERROR';

/**
 * Whether a detail or form page's resource is missing: the API answered 404, or the ID in the
 * URL is not an ID at all (the route's ID check answers 400 VALIDATION_ERROR). Both show the
 * not-found state, so /vpc/vpcs/garbage does not offer a Retry that cannot help.
 */
export function isMissingResource(error: unknown): boolean {
  return (
    isNotFound(error) ||
    (error instanceof ApiError &&
      error.status === HTTP_BAD_REQUEST &&
      error.code === VALIDATION_ERROR_CODE)
  );
}
