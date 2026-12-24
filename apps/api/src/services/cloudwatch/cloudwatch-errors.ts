const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

/**
 * An error shaped like an AWS SDK service error, so the app's error handler (toApiError) maps it
 * to the given status. CloudWatch overwrites alarms and dashboards on a repeated put and answers
 * success for missing ones, so Playground raises these itself.
 */
export class CloudwatchRequestError extends Error {
  readonly $metadata: { httpStatusCode: number };

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = code;
    this.$metadata = { httpStatusCode: status };
  }
}

export function notFoundError(message: string): CloudwatchRequestError {
  return new CloudwatchRequestError('ResourceNotFoundException', message, HTTP_NOT_FOUND);
}

/** The answer to an edit that no longer fits the alarm, dashboard or query as it is now. */
export function changedSinceOpenedError(subject: string): CloudwatchRequestError {
  return new CloudwatchRequestError(
    'ChangedSinceOpened',
    `${subject} changed since you opened this page. Nothing was saved. Open the page again to see the current state.`,
    HTTP_CONFLICT,
  );
}

export function alreadyExistsError(message: string): CloudwatchRequestError {
  return new CloudwatchRequestError('ResourceAlreadyExistsException', message, HTTP_CONFLICT);
}
