import { ApiError, isNotFound } from '../../../api/client';

const HTTP_BAD_REQUEST = 400;
const VALIDATION_ERROR_CODE = 'VALIDATION_ERROR';
/** EC2 refuses an ID of the wrong length, for example with InvalidRouteServerId.Malformed. */
const MALFORMED_ID_CODE = /Malformed$/;

/**
 * Whether a detail or form page's resource is missing: the API answered 404, or the ID in the
 * URL is not an ID at all (400 from the route's ID check or from EC2). Both show the
 * not-found state, so /vpc/vpcs/garbage does not offer a Retry that cannot help.
 */
export function isMissingResource(error: unknown): boolean {
  return (
    isNotFound(error) ||
    (error instanceof ApiError &&
      error.status === HTTP_BAD_REQUEST &&
      (error.code === VALIDATION_ERROR_CODE || MALFORMED_ID_CODE.test(error.code)))
  );
}
