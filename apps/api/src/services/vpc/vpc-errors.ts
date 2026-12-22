const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

/**
 * An error shaped like an SDK service error, so toApiError keeps its name as the code and its
 * status (409 passes through). Used for Playground's own refusals, such as the default VPC.
 */
export class VpcRequestError extends Error {
  readonly $metadata: { httpStatusCode: number };

  constructor(name: string, message: string, httpStatusCode = HTTP_CONFLICT) {
    super(message);
    this.name = name;
    this.$metadata = { httpStatusCode };
  }
}

/** 404 for an ID the emulator answers with an empty list, or with another error. */
export function notFoundError(code: string, resourceType: string, id: string): VpcRequestError {
  return new VpcRequestError(code, `The ${resourceType} '${id}' does not exist`, HTTP_NOT_FOUND);
}

/** 400 for input the request schemas cannot check on their own. */
export function invalidInputError(message: string): VpcRequestError {
  return new VpcRequestError('VALIDATION_ERROR', message, HTTP_BAD_REQUEST);
}

/** Playground never deletes the default VPC or its subnets: EC2 launches and pickers use them. */
export const DEFAULT_VPC_PROTECTED = 'DEFAULT_VPC_PROTECTED';
