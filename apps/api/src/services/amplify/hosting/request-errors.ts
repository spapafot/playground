const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;

/**
 * An error shaped like an AWS SDK service error, so the app's error handler (toApiError) maps it
 * to its status. The emulator accepts some Amplify inputs AWS would refuse (a duplicate branch
 * display name, a branch that does not exist in a domain), so Playground checks them itself.
 */
export class AmplifyRequestError extends Error {
  readonly $metadata: { httpStatusCode: number };

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = code;
    this.$metadata = { httpStatusCode: status };
  }
}

/** The same code the request validation answers with, for checks that need emulator state. */
export function validationError(message: string): AmplifyRequestError {
  return new AmplifyRequestError('VALIDATION_ERROR', message, HTTP_BAD_REQUEST);
}

export function conflictError(message: string): AmplifyRequestError {
  return new AmplifyRequestError('ConflictException', message, HTTP_CONFLICT);
}
