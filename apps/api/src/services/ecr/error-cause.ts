/** What ECR wraps around the cause of a refusal; the first group is the cause. */
const WRAPPERS = [
  /^Invalid parameter at '\w+' failed to satisfy constraint: '(.+?)\s*'$/s,
  /^The Amazon ECR action failed due to a KMS exception: (.+?) \(Service: AWSKMS;.*\)$/s,
];

function causeOf(message: string): string | undefined {
  for (const wrapper of WRAPPERS) {
    const cause = wrapper.exec(message)?.[1];
    if (cause) return cause;
  }
  return undefined;
}

/** Sends a request, and keeps only the cause in the message when ECR refuses it. */
export async function withPlainErrors<Response>(request: Promise<Response>): Promise<Response> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof Error) error.message = causeOf(error.message) ?? error.message;
    throw error;
  }
}
