import type { UnsuccessfulItem } from '@aws-sdk/client-ec2';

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

/**
 * Throws the first failure of a delete that takes several IDs: those calls answer 200 with the
 * failures in the body. A code that ends in NotFound becomes a 404, as elsewhere.
 */
export function assertAllDeleted(
  unsuccessful: UnsuccessfulItem[] | undefined,
  resource: string,
): void {
  const failure = unsuccessful?.[0];
  if (!failure) return;
  throw new VpcRequestError(
    failure.Error?.Code ?? 'DependencyViolation',
    failure.Error?.Message ?? `Could not delete the ${resource} ${failure.ResourceId ?? ''}.`,
  );
}

/** Adds a sentence to the message of an error, which keeps its code and its status. */
export function addToMessage(error: unknown, sentence: string): void {
  if (!(error instanceof Error)) return;
  const message = error.message.trimEnd();
  error.message = `${/[.!?]$/.test(message) ? message : `${message}.`} ${sentence}`;
}

/** 400 for input the request schemas cannot check on their own. */
export function invalidInputError(message: string): VpcRequestError {
  return new VpcRequestError('VALIDATION_ERROR', message, HTTP_BAD_REQUEST);
}

/** Playground never deletes the default VPC or its subnets: EC2 launches and pickers use them. */
export const DEFAULT_VPC_PROTECTED = 'DEFAULT_VPC_PROTECTED';
