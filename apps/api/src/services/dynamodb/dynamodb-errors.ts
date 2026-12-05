const HTTP_BAD_REQUEST = 400;

/**
 * An error shaped like an AWS SDK service error, so the app's error handler (toApiError) maps
 * it to the given status and code instead of a 500.
 */
export class DynamodbRequestError extends Error {
  readonly $metadata: { httpStatusCode: number };

  constructor(code: string, message: string, status: number = HTTP_BAD_REQUEST) {
    super(message);
    this.name = code;
    this.$metadata = { httpStatusCode: status };
  }
}

export function invalidInput(message: string): DynamodbRequestError {
  return new DynamodbRequestError('VALIDATION_ERROR', message);
}
