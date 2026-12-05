const HTTP_BAD_REQUEST = 400;

/**
 * An error shaped like an AWS SDK service error, so the app's error handler (toApiError) answers
 * it with its status and code instead of a 500.
 */
export class CognitoSettingsRequestError extends Error {
  readonly $metadata: { httpStatusCode: number };

  constructor(code: string, message: string, status: number = HTTP_BAD_REQUEST) {
    super(message);
    this.name = code;
    this.$metadata = { httpStatusCode: status };
  }
}
