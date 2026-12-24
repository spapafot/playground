import { ApiError } from '../../../api/client';

const PORT_TAKEN_CODE = 'DuplicateListenerException';

/** Another listener has the port, which can be newer than the page. */
export function isPortTaken(error: unknown): boolean {
  return error instanceof ApiError && error.code === PORT_TAKEN_CODE;
}

/** Why the last save was refused, as long as the field still holds the port that is taken. */
export function takenPortError(
  save: { error: ApiError | null; variables: { port?: number } | undefined },
  port: string,
): string | undefined {
  return isPortTaken(save.error) && save.variables?.port === Number(port)
    ? save.error?.message
    : undefined;
}
