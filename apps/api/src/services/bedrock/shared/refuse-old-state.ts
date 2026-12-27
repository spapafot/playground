const HTTP_CONFLICT = 409;

/**
 * For calls that take the date or the hash of the state that the page shows. Bedrock refuses an
 * old one with a ConflictException that does not say so; `message` does.
 */
export async function refuseOldState<Result>(
  message: string,
  call: () => Promise<Result>,
): Promise<Result> {
  try {
    return await call();
  } catch (error) {
    if (!(error instanceof Error) || error.name !== 'ConflictException') throw error;
    throw Object.assign(new Error(message, { cause: error }), {
      name: 'ChangedSinceOpened',
      $metadata: { httpStatusCode: HTTP_CONFLICT },
    });
  }
}
