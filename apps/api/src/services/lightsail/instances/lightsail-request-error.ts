const HTTP_BAD_REQUEST = 400;

/**
 * An error shaped like a Lightsail SDK error, so toApiError maps it by name the way it maps the
 * emulator's own: OperationFailureException becomes 409, InvalidInputException stays 400. Used
 * for the checks Playground makes that the emulator does not.
 */
export class LightsailRequestError extends Error {
  readonly $metadata = { httpStatusCode: HTTP_BAD_REQUEST };

  constructor(name: 'InvalidInputException' | 'OperationFailureException', message: string) {
    super(message);
    this.name = name;
  }
}
