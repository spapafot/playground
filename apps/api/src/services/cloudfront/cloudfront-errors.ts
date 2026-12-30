const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_PRECONDITION_FAILED = 412;

function clientError(name: string, message: string, httpStatusCode: number): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}

/** For a part of a distribution, such as an origin, that a fresh read no longer has. */
export function missingPartError(message: string): Error {
  return clientError('NoSuchPart', message, HTTP_NOT_FOUND);
}

export function conflictError(message: string): Error {
  return clientError('DistributionConflict', message, HTTP_CONFLICT);
}

export function invalidInputError(message: string): Error {
  return clientError('InvalidInput', message, HTTP_BAD_REQUEST);
}

/** Somebody else saved between the read and the write, so the ETag of the read is an old one. */
export function isStaleETag(error: unknown): boolean {
  const { name, $metadata } = (error ?? {}) as {
    name?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    name === 'PreconditionFailed' ||
    name === 'InvalidIfMatchVersion' ||
    $metadata?.httpStatusCode === HTTP_PRECONDITION_FAILED
  );
}
