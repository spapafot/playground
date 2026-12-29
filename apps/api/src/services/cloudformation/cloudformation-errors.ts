const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

const VALIDATION_ERROR = 'ValidationError';
// "Stack with id <id> does not exist", "Stack [<id>] does not exist", "Stack: <id> does not exist"
const MISSING_STACK_MESSAGE = /^Stack\b.* does not exist/s;
const NOT_IMPORTED_MESSAGE = /^Export .* (is not imported|does not exist)/;

function cloudFormationError(name: string, httpStatusCode: number, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}

export function stackNotFoundError(message: string): Error {
  return cloudFormationError('ResourceNotFoundException', HTTP_NOT_FOUND, message);
}

export function staleChangeSetError(name: string): Error {
  return cloudFormationError(
    'ChangedSinceOpened',
    HTTP_CONFLICT,
    `The stack was updated after the change set ${name} was created, so its changes are out of date. Nothing was changed. Create a new change set.`,
  );
}

export function templateTooLargeError(): Error {
  return cloudFormationError(
    'TemplateTooLarge',
    HTTP_BAD_REQUEST,
    'A template can have up to 1 MB.',
  );
}

/** CloudFormation answers a missing stack with the same 400 as a wrong request. */
export async function withMissingStack<Result>(call: () => Promise<Result>): Promise<Result> {
  try {
    return await call();
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === VALIDATION_ERROR &&
      MISSING_STACK_MESSAGE.test(error.message)
    ) {
      throw stackNotFoundError(error.message);
    }
    throw error;
  }
}

/**
 * ListImports refuses an export that no stack imports instead of answering an empty list, and one
 * that went with its stack while a page still shows it.
 */
export function isNotImportedError(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.name === VALIDATION_ERROR &&
    NOT_IMPORTED_MESSAGE.test(error.message)
  );
}

/** The operation of this token runs already: the first of two equal requests started it. */
export function isRepeatedRequestError(error: unknown): boolean {
  return error instanceof Error && error.name === 'TokenAlreadyExistsException';
}
