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

/** Playground never deletes the default VPC or its subnets: EC2 launches and pickers use them. */
export const DEFAULT_VPC_PROTECTED = 'DEFAULT_VPC_PROTECTED';
