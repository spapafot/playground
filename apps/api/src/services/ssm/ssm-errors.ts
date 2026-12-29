const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;

// Reading the tags of a missing parameter answers the second one
const MISSING_PARAMETER_ERRORS = new Set(['ParameterNotFound', 'InvalidResourceId']);

function ssmError(name: string, httpStatusCode: number, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}

export function parameterNotFoundError(name: string): Error {
  return ssmError('ParameterNotFound', HTTP_NOT_FOUND, `The parameter ${name} does not exist.`);
}

/** The service refuses an image only after it has answered that the parameter was saved. */
export function imageNotStoredError(name: string): Error {
  return ssmError(
    'ImageNotAvailable',
    HTTP_BAD_REQUEST,
    `The value of ${name} was not saved: this account has no available AMI with this ID.`,
  );
}

export function invalidLabelsError(labels: readonly string[]): Error {
  return ssmError(
    'InvalidLabels',
    HTTP_BAD_REQUEST,
    `Parameter Store did not attach these labels: ${labels.join(', ')}.`,
  );
}

/** Names the parameter: the emulator's own message for a missing one is "UnknownError". */
export async function namingParameter<Result>(
  name: string,
  call: () => Promise<Result>,
): Promise<Result> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof Error && MISSING_PARAMETER_ERRORS.has(error.name)) {
      throw parameterNotFoundError(name);
    }
    throw error;
  }
}
